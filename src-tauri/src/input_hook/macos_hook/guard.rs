//! macOS input safety. Only the child owns global observers. No listening socket,
//! named pipe, permission request, key log, or access to the UI from callbacks.
//! A private inherited socket carries existing pet messages and short-lived leases.
use super::*;
use super::super::{monotonic_ms, HOOKS_PAUSED};
use std::{
    fs::{self, OpenOptions},
    io::{self, BufRead, BufReader, Read, Write},
    net::Shutdown,
    os::fd::{AsFd, OwnedFd},
    os::unix::{fs::{MetadataExt, OpenOptionsExt}, net::UnixStream},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::{atomic::{AtomicU8, Ordering::*}, mpsc, Arc, Mutex, OnceLock},
};
use tauri::AppHandle;
use serde::{Deserialize, Serialize};

const CHILD_ARG: &str = "--xiaohei-input-worker";
const STOP_ARG: &str = "--stop-input";
const SAFE: &str = "xiaohei-input.paused";
const DIRTY: &str = "xiaohei-input.running";
const LOG: &str = "xiaohei-input.log";
const STALL_MS: u64 = 5_000;
const DEADLINE_MS: u64 = 8_000;
const LEASE: u8 = 0x40;
const LISTEN: u8 = 1;
const AX: u8 = 2;
const RUNNING: u8 = 0;
const DONE: u8 = 1;
const TIMED_OUT: u8 = 2;
const DISABLED: u8 = 3;
const STALLED: u8 = 4;
const SESSION_CHANGED: u8 = 5;
const FAILED: u8 = 6;

static STARTED: AtomicBool = AtomicBool::new(false);
static EXIT: AtomicBool = AtomicBool::new(false);
static SAFE_MODE: AtomicBool = AtomicBool::new(true);
static OFFLINE: AtomicBool = AtomicBool::new(false);
static LIVE: AtomicBool = AtomicBool::new(false);
static MAIN_HEARTBEAT: AtomicU64 = AtomicU64::new(0);
static MAIN_PENDING: AtomicBool = AtomicBool::new(false);
static LAST_WINDOW: AtomicU64 = AtomicU64::new(0);
static SUPERVISOR: OnceLock<thread::Thread> = OnceLock::new();
static FINISHED: AtomicBool = AtomicBool::new(false);
static MARKER_LOCK: Mutex<()> = Mutex::new(());
static LOG_LOCK: Mutex<()> = Mutex::new(());

extern "C" {
    fn geteuid() -> u32;
    fn getppid() -> i32;
    fn proc_pidpath(pid: i32, buffer: *mut u8, size: u32) -> i32;
}

fn path(name: &str) -> PathBuf { crate::config::app_data_dir().join(name) }
fn mark(name: &str) -> io::Result<()> {
    let dir = crate::config::app_data_dir();
    fs::create_dir_all(&dir)?;
    // A marker is presence-only. Never truncate a file at a user-supplied symlink.
    match OpenOptions::new().create_new(true).write(true).mode(0o600).open(dir.join(name)) {
        Ok(_) => Ok(()),
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists && name == SAFE => Ok(()),
        Err(e) => Err(e),
    }
}
fn clear(name: &str) -> bool {
    match fs::remove_file(path(name)) {
        Ok(()) => true,
        Err(e) => e.kind() == io::ErrorKind::NotFound,
    }
}

// Deliberately closed diagnostic vocabulary. Never log input values, app titles or IPC frames.
fn record(action: &str) {
    use std::time::{SystemTime, UNIX_EPOCH};
    let Ok(_lock) = LOG_LOCK.lock() else { return };
    let at = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
    let p = path(LOG);
    if p.metadata().is_ok_and(|m| m.len() >= 64 * 1024) {
        let _ = fs::rename(&p, p.with_extension("log.previous"));
    }
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).mode(0o600)
        .custom_flags(0x100 /* O_NOFOLLOW on Darwin */).open(p) {
        let _ = writeln!(f, "{at} {action}");
    }
}

pub(crate) fn note_window(width: f64, height: f64, ignored: bool, success: bool) {
    let stamp = ((width as u64) << 32) | ((height as u64) << 2) | u64::from(!success);
    if LAST_WINDOW.swap(stamp, Relaxed) != stamp {
        record(&format!("window {:.0}x{:.0} ignores_mouse={ignored} applied={success}", width, height));
    }
}

fn active_session() -> bool {
    if crate::macos_window::is_display_sleeping() { return false; }
    // Also check initial state: a login item may start after the resign/lock notification.
    if !fs::metadata("/dev/console").is_ok_and(|m| m.uid() == unsafe { geteuid() }) {return false;}
    unsafe {
        let session = CGSessionCopyCurrentDictionary();
        if session.is_null() {return false;}
        let flag = |name: &str| {
            let key = cf_string_from_str(name);
            if key.is_null() {return None;}
            let value = CFDictionaryGetValue(session, key);
            CFRelease(key);
            if value.is_null() { None } else { Some(value == kCFBooleanTrue) }
        };
        let active = flag("kCGSSessionOnConsoleKey") == Some(true)
            && flag("kCGSessionLoginDoneKey") != Some(false)
            && flag("CGSSessionScreenIsLocked") != Some(true);
        CFRelease(session);
        active
    }
}

// These are preflight APIs only. No service is reset or asked to display a prompt.
fn grants() -> u8 {
    unsafe { u8::from(CGPreflightListenEventAccess()) * LISTEN | u8::from(AXIsProcessTrusted()) * AX }
}

pub(super) fn safe_mode() -> bool { SAFE_MODE.load(Acquire) || OFFLINE.load(Acquire) }

pub(crate) fn listening() -> bool {
    LIVE.load(Acquire) && !safe_mode() && !EXIT.load(Acquire) && !HOOKS_PAUSED.load(Acquire)
        && !crate::macos_window::is_display_sleeping()
}

pub(crate) fn invalidate_listeners() {
    LIVE.store(false, Release);
    MAC_WAKE_GEN.fetch_add(1, AcqRel);
    if let Some(t) = SUPERVISOR.get() { t.unpark(); }
}

fn latch(reason: &str) -> bool {
    let _guard = MARKER_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    SAFE_MODE.store(true, Release);
    invalidate_listeners();
    let ok = mark(SAFE).is_ok();
    record(reason);
    ok
}

pub(crate) fn emergency_stop() { latch("stopped by user"); }

pub(crate) fn trigger_macos_reconnect() {
    if OFFLINE.load(Acquire) || EXIT.load(Acquire) { return; }
    let _guard = MARKER_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if !clear(SAFE) { return; }
    invalidate_listeners();
    SAFE_MODE.store(false, Release);
    record("manual reconnect requested");
}

pub(crate) fn shutdown() {
    if !STARTED.load(Acquire) || EXIT.swap(true, AcqRel) {return;}
    invalidate_listeners();
    // Bounded wait only on application exit. A stuck supervisor leaves the dirty marker.
    let stop = Instant::now() + Duration::from_millis(1600);
    while !FINISHED.load(Acquire) && Instant::now() < stop {
        thread::sleep(Duration::from_millis(15));
    }
}

fn probe_main() {
    if MAIN_PENDING.swap(true, AcqRel) { return; }
    let beat = RcBlock::new(|| {
        MAIN_HEARTBEAT.store(monotonic_ms(), Release);
        MAIN_PENDING.store(false, Release);
    });
    unsafe {
        let main = CFRunLoopGetMain();
        CFRunLoopPerformBlock(main, kCFRunLoopCommonModes, &beat);
        CFRunLoopWakeUp(main);
    }
}

pub(crate) fn start_input_listeners(app: AppHandle) {
    if STARTED.swap(true, AcqRel) {return;}
    let offline = std::env::args().any(|arg| matches!(arg.as_str(), "--xiaohei-demo" | "--safe-mode"));
    OFFLINE.store(offline, Release);
    crate::macos_window::ensure_display_sleep_watcher_on_main(&app);
    if offline {
        FINISHED.store(true, Release);
        return;
    }
    if path(DIRTY).exists() {
        if latch("safe mode after unclean listener exit") { clear(DIRTY); }
    } else {
        SAFE_MODE.store(path(SAFE).try_exists().unwrap_or(true), Release);
    }
    thread::spawn(move || {
        let _ = SUPERVISOR.set(thread::current());
        supervise(app);
        FINISHED.store(true, Release);
    });
}

// This is available even if the app's menu and UI loop have stopped responding.
// No Tauri initialization, IPC endpoint or permission API in the stop path.
pub(crate) fn dispatch_early(args: &[String]) -> Option<i32> {
    if args.get(1).map(String::as_str) == Some(STOP_ARG) {
        return Some(if latch("external stop requested") { 0 } else { 1 });
    }
    if args.get(1).map(String::as_str) == Some(CHILD_ARG) {
        return Some(worker().unwrap_or(FAILED).into());
    }
    None
}

#[derive(Serialize, Deserialize)]
enum Packet {
    Input(RawHookMsg, bool),
    Pulse { tap: bool, appkit: bool, hid: bool, devices: u64 },
}

// Only this direct child can send messages to this parent. No stdout logging,
// shared filesystem transport, ports or externally connectable endpoints.
struct Listener {
    child: Child,
    pipe: UnixStream,
    reader: Option<thread::JoinHandle<()>>,
    last_pulse: Arc<AtomicU64>,
    generation: u64,
    grants: u8,
}

impl Listener {
    fn spawn(access: u8) -> io::Result<Self> {
        let generation = wake_gen();
        let (pipe, remote) = UnixStream::pair()?;
        pipe.set_write_timeout(Some(Duration::from_millis(200)))?;
        let stream = pipe.try_clone()?;
        let child = Command::new(std::env::current_exe()?)
            .arg(CHILD_ARG)
            .stdin(Stdio::from(OwnedFd::from(remote)))
            .stdout(Stdio::null()).stderr(Stdio::null()).spawn()?;
        record(&format!("listener pid={} listen={} ax={}", child.id(), access & LISTEN != 0, access & AX != 0));
        let last_pulse = Arc::new(AtomicU64::new(monotonic_ms()));
        let pulse = last_pulse.clone();
        let reader = thread::spawn(move || {
            let mut input = BufReader::new(stream);
            let mut line = Vec::with_capacity(160);
            while generation == wake_gen() {
                line.clear();
                match input.by_ref().take(512).read_until(b'\n', &mut line) {
                    Ok(0) | Err(_) => break,
                    Ok(_) => {}
                }
                if generation != wake_gen() {break;}
                match serde_json::from_slice::<Packet>(&line) {
                    Ok(Packet::Pulse{tap, appkit, hid, devices}) => {
                        pulse.store(monotonic_ms(), Release);
                        TAP_ACTIVE.store(tap, Release);
                        TAP_HAS_KEYBOARD.store(tap, Release);
                        APPKIT_MONITOR_ACTIVE.store(appkit, Release);
                        HID_ACTIVE.store(hid, Release);
                        HID_DEVICE_COUNT.store(devices, Release);
                    }
                    Ok(Packet::Input(msg, pen)) if listening() => {
                        if let RawHookMsg::KeyDown{source,..} = &msg {
                            let counter = match source {
                                KeySource::Primary => &TAP_KEY_EVENTS,
                                KeySource::Hid => &HID_KEY_EVENTS,
                                KeySource::AppKit => &APPKIT_KEY_EVENTS,
                            };
                            counter.fetch_add(1, Relaxed);
                        }
                        if matches!(msg, RawHookMsg::MouseMove{..} | RawHookMsg::MouseDown("left")) {
                            if pen {super::super::record_pen_input()} else {super::super::record_regular_mouse_input()}
                        }
                        if let Some(tx) = HOOK_TX.get() {
                            let _ = tx.try_send(RawHookMsg::FromHelper(generation, Box::new(msg)));
                        }
                    }
                    Ok(_) => {}
                    Err(_) => break,
                }
            }
        });
        Ok(Self{child, pipe, reader:Some(reader), last_pulse, generation, grants:access})
    }

    fn stop(&mut self) -> bool {
        invalidate_listeners();
        let _ = self.pipe.shutdown(Shutdown::Both);
        let until = Instant::now()+Duration::from_millis(1000);
        let mut clean = true;
        loop {
            match self.child.try_wait() {
                Ok(Some(_)) => break,
                Ok(None) if Instant::now() < until => thread::sleep(Duration::from_millis(15)),
                _ => {
                    // Only our own unreaped Child handle. Never target a name, UID or saved PID.
                    clean = false;
                    let _ = self.child.kill();
                    let _ = self.child.wait();
                    break;
                }
            }
        }
        if let Some(reader) = self.reader.take() {let _ = reader.join();}
        TAP_ACTIVE.store(false, Release);
        TAP_HAS_KEYBOARD.store(false, Release);
        APPKIT_MONITOR_ACTIVE.store(false, Release);
        HID_ACTIVE.store(false, Release);
        HID_DEVICE_COUNT.store(0, Release);
        record(if clean {"listener released"} else {"listener failed to stop in time"});
        clean
    }
}

fn fresh(last: u64, now: u64, limit: u64) -> bool {
    last > 0 && now.saturating_sub(last) < limit
}

#[derive(Default)]
struct Retry(u8);
impl Retry {
    fn delay(&mut self, cause: u8) -> Option<Duration> {
        if cause != TIMED_OUT || self.0 >= 2 {return None;}
        self.0 += 1;
        Some(Duration::from_secs(if self.0 == 1 {3} else {15}))
    }
}

// While paused, detach all global monitors. Preserve the existing resume shortcut
// by checking only the configured chord, with a release edge before rearming.
fn resume_chord() -> bool {
    let Some((ctrl,alt,shift,vk)) = super::super::pause_hotkey_store().lock().ok()
        .and_then(|s| crate::config::parse_pause_hotkey_vk(&s)) else {return false;};
    let flags = unsafe {CGEventSourceFlagsState(K_CG_EVENT_SOURCE_STATE_COMBINED_SESSION_STATE)};
    if (flags & (FLAG_CONTROL | 0x100000) != 0, flags & FLAG_OPTION != 0, flags & 0x20000 != 0)
        != (ctrl,alt,shift) {return false;}
    (0..128u16).any(|kc| macos_keycode_to_vk(kc) == Some(vk)
        && unsafe {CGEventSourceKeyState(K_CG_EVENT_SOURCE_STATE_COMBINED_SESSION_STATE,kc)})
}

fn supervise(app: AppHandle) {
    let mut listener: Option<Listener> = None;
    let mut retry = Retry::default();
    let mut after = Instant::now();
    let mut chord_armed = false;
    let mut access = 0;
    let mut session = false;
    let mut last_check = Instant::now() - Duration::from_secs(3);
    let mut last_pulse_log = Instant::now();
    let mut was_safe = safe_mode();
    record(&format!("start {} safety-v1 safe={was_safe}",env!("CARGO_PKG_VERSION")));
    loop {
        let exit = EXIT.load(Acquire);
        if !safe_mode() && path(SAFE).try_exists().unwrap_or(true) {
            SAFE_MODE.store(true, Release);
            invalidate_listeners();
        }
        let safe = safe_mode();
        let paused = HOOKS_PAUSED.load(Acquire);
        let sleeping = crate::macos_window::is_display_sleeping();
        if was_safe && !safe {
            retry = Retry::default();
            after = Instant::now();
            last_check = after - Duration::from_secs(3);
        }
        was_safe = safe;
        if !exit && !safe && !sleeping && last_check.elapsed() >= Duration::from_millis(900) {
            let active = active_session();
            let now_access = if active {grants()} else {0};
            if session != active || access != now_access {
                record(&format!("active_session={active} grants={now_access}"));
                session = active;
                access = now_access;
            }
            last_check = Instant::now();
        } else if sleeping || safe {
            access = 0;
            session = false;
        }
        let eligible = !exit && !safe && !sleeping && session && access != 0;
        let wanted = eligible && !paused;
        if wanted {probe_main();}
        let ui_ok = fresh(MAIN_HEARTBEAT.load(Acquire), monotonic_ms(), STALL_MS);
        let mut failure = None;
        if let Some(job) = listener.as_mut() {
            let different = job.generation != wake_gen() || job.grants != access;
            if wanted && !different {
                let status = job.child.try_wait();
                if let Ok(Some(code)) = status {
                    failure = Some(code.code().and_then(|n| u8::try_from(n).ok()).unwrap_or(FAILED));
                } else if status.is_err() || !ui_ok ||
                        !fresh(job.last_pulse.load(Acquire), monotonic_ms(), DEADLINE_MS) {
                    failure = Some(STALLED);
                } else if job.pipe.write_all(&[LEASE|access]).is_err() {
                    // The helper may be completing its cleanup. Reap first to recover its exit reason.
                    failure = Some(FAILED);
                } else if last_pulse_log.elapsed() > Duration::from_secs(60) {
                    record(&format!("healthy passive_tap={} hid={} appkit={}",
                        TAP_ACTIVE.load(Acquire), HID_ACTIVE.load(Acquire), APPKIT_MONITOR_ACTIVE.load(Acquire)));
                    last_pulse_log = Instant::now();
                }
            }
            if !wanted || different || failure.is_some() {
                let clean = job.stop();
                if !clean {
                    failure = Some(STALLED);
                } else if failure == Some(FAILED) {
                    failure = job.child.try_wait().ok().flatten().and_then(|s| s.code())
                        .and_then(|n| u8::try_from(n).ok()).filter(|n| *n != DONE).or(Some(FAILED));
                }
                listener = None;
                if let Some(reason) = failure {
                    if reason == SESSION_CHANGED {
                        last_check = Instant::now() - Duration::from_secs(3);
                        after = Instant::now() + Duration::from_secs(1);
                        record("session or access changed");
                    } else if let Some(delay) = retry.delay(reason) {
                        after = Instant::now() + delay;
                        record(&format!("tap timeout, detached for {}s",delay.as_secs()));
                    } else {
                        latch(&format!("safe mode, listener exit reason={reason}"));
                    }
                }
                clear(DIRTY);
                if exit {break;}
                continue;
            }
        }
        if exit {break;}
        if wanted && listener.is_none() && ui_ok && Instant::now() >= after
            && !safe_mode() && !EXIT.load(Acquire) {
            // Set before spawn, remove only after the worker has exited. A forced
            // reboot, parent crash or hang leaves the next launch in safe mode.
            if mark(DIRTY).is_err() {
                latch("cannot arm safety marker");
            } else {
                match Listener::spawn(access) {
                    Ok(mut job) => {
                        LIVE.store(true, Release);
                        if job.generation == wake_gen() && listening() {
                            let _ = job.pipe.write_all(&[LEASE|access]);
                        }
                        listener = Some(job);
                    }
                    Err(_) => {
                        latch("listener launch failed");
                        clear(DIRTY);
                    }
                }
            }
        }
        if paused && eligible && !is_secure_event_input_enabled() {
            let pressed = resume_chord();
            if chord_armed && pressed {
                let ui = app.clone();
                let _ = app.run_on_main_thread(move || {crate::tray::set_pause_guard(&ui,false);});
            }
            chord_armed = !pressed;
        } else {chord_armed = false;}
        let wait = if paused && eligible {45} else if listener.is_some() {400} else {250};
        thread::park_timeout(Duration::from_millis(wait));
    }
}

// Worker state lives in the child. It can revoke its own lease even if both
// event processing and the parent's UI have stalled.
static REASON: AtomicU8 = AtomicU8::new(RUNNING);
static TAP_BEAT: AtomicU64 = AtomicU64::new(0);
static HID_BEAT: AtomicU64 = AtomicU64::new(0);
static PUMP_BEAT: AtomicU64 = AtomicU64::new(0);

pub(super) fn worker_accepting() -> bool { REASON.load(Acquire) == RUNNING }
fn stop_worker(reason: u8) {let _=REASON.compare_exchange(RUNNING,reason,AcqRel,Acquire);}
pub(super) fn disabled(timeout: bool) {stop_worker(if timeout {TIMED_OUT} else {DISABLED});}
pub(super) fn beat_hid() { HID_BEAT.store(monotonic_ms(), Release); }
pub(super) fn hid_finished() { HID_BEAT.store(0, Release); }
pub(super) fn beat_tap() { TAP_BEAT.store(monotonic_ms(), Release); }

fn valid_parent() -> bool {
    use std::os::unix::ffi::OsStrExt;
    let mut exe = [0u8;4096];
    let parent = unsafe {getppid()};
    if parent <= 1 || unsafe {proc_pidpath(parent, exe.as_mut_ptr(),exe.len() as u32)} <= 0 { return false; }
    let Some(len) = exe.iter().position(|c| *c == 0) else {return false;};
    std::env::current_exe().is_ok_and(|p| p.as_os_str().as_bytes() == &exe[..len]) && unsafe { getppid() } == parent
}

fn worker() -> io::Result<u8> {
    if !valid_parent() {return Ok(FAILED);}
    let mut pipe = UnixStream::from(io::stdin().as_fd().try_clone_to_owned()?);
    pipe.peer_addr()?;
    pipe.set_read_timeout(Some(Duration::from_secs(2)))?;
    pipe.set_write_timeout(Some(Duration::from_secs(1)))?;
    let mut command = [0u8;1];
    pipe.read_exact(&mut command)?;
    let access = command[0] ^ LEASE;
    if !(1..=3).contains(&access) || path(SAFE).exists() || !path(DIRTY).exists() {
        return Ok(FAILED);
    }
    let control = pipe.try_clone()?;
    PUMP_BEAT.store(monotonic_ms(), Release);
    thread::spawn(move || watch_parent(control, command));
    if !active_session() || grants() != access {return Ok(SESSION_CHANGED);}
    let (tx, rx) = mpsc::sync_channel(512);
    if HOOK_TX.set(tx).is_err() {return Ok(FAILED);}
    let writer = thread::spawn(move || forward(pipe,rx));
    let listen = access & LISTEN != 0;
    let hid = listen && !is_macos_hid_keyboard_disabled_env(std::env::var("KUROCAT_MACOS_DISABLE_HID").ok().as_deref());
    let tap_thread = listen.then(|| {
        beat_tap();
        thread::spawn(|| {
            run_event_tap_loop();
            TAP_BEAT.store(0,Release);
        })
    });
    let hid_thread = hid.then(|| {beat_hid(); thread::spawn(run_hid_loop)});
    if access & AX != 0 {
        objc2::rc::autoreleasepool(|_| run_appkit(listen));
    } else {
        while worker_accepting() {
            PUMP_BEAT.store(monotonic_ms(),Release);
            thread::sleep(Duration::from_millis(100));
        }
    }
    if let Some(t) = tap_thread {let _ = t.join();}
    if let Some(t) = hid_thread {let _ = t.join();}
    let _ = writer.join();
    Ok(REASON.load(Acquire))
}

fn watch_parent(mut input: UnixStream, expected: [u8;1]) {
    let mut lease = [0u8;1];
    while worker_accepting() {
        if input.read_exact(&mut lease).is_err() || lease != expected {
            stop_worker(DONE);
            break;
        }
        let now = monotonic_ms();
        if [PUMP_BEAT.load(Acquire),TAP_BEAT.load(Acquire),HID_BEAT.load(Acquire)]
            .into_iter().any(|last| last != 0 && !fresh(last, now, STALL_MS)) {
            stop_worker(STALLED);
        }
        if path(SAFE).exists() || !active_session() {stop_worker(SESSION_CHANGED);}
    }
    // Parent death plus a stuck driver must not leave the helper behind.
    thread::sleep(Duration::from_millis(1200));
    std::process::exit(REASON.load(Acquire).into());
}

fn run_appkit(listen: bool) {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSApplication, NSApplicationActivationPolicy};
    use objc2_foundation::{NSDate, NSDefaultRunLoopMode};
    let Some(mtm) = MainThreadMarker::new() else {stop_worker(FAILED); return;};
    let app = NSApplication::sharedApplication(mtm);
    if !app.setActivationPolicy(NSApplicationActivationPolicy::Prohibited) {
        stop_worker(FAILED);
        return;
    }
    app.finishLaunching();
    let mut monitor: Option<Retained<AnyObject>> = None;
    let mut mouse = false;
    while worker_accepting() {
        PUMP_BEAT.store(monotonic_ms(), Release);
        // When only Accessibility is available, keep pointer/scroll animation
        // via the passive AppKit monitor, without creating a Quartz event tap.
        let fallback = !listen || TAP_BEAT.load(Acquire)==0;
        if monitor.is_none() || fallback != mouse {
            if let Some(old) = monitor.take() {unsafe {NSEvent::removeMonitor(&old)}}
            mouse = fallback;
            monitor = appkit_monitor(mouse);
            APPKIT_MONITOR_ACTIVE.store(monitor.is_some(), Release);
            if monitor.is_none() {
                if !listen {stop_worker(FAILED);}
                break;
            }
        }
        objc2::rc::autoreleasepool(|_| {
            let until = NSDate::dateWithTimeIntervalSinceNow(0.15);
            if let Some(e) = app.nextEventMatchingMask_untilDate_inMode_dequeue(
                NSEventMask::Any, Some(&until), unsafe{NSDefaultRunLoopMode}, true) {
                app.sendEvent(&e);
            }
        });
    }
    if let Some(old) = monitor {unsafe {NSEvent::removeMonitor(&old)}}
    APPKIT_MONITOR_ACTIVE.store(false,Release);
    while worker_accepting() {
        PUMP_BEAT.store(monotonic_ms(),Release);
        thread::sleep(Duration::from_millis(100));
    }
}

fn forward(mut pipe: UnixStream, rx: mpsc::Receiver<RawHookMsg>) {
    let start = Instant::now();
    let mut next = start;
    let mut line = Vec::with_capacity(160);
    while worker_accepting() {
        let now = Instant::now();
        let msg = if now >= next {
            next = now + Duration::from_millis(400);
            let tap = TAP_ACTIVE.load(Acquire);
            let appkit = APPKIT_MONITOR_ACTIVE.load(Acquire);
            let hid = HID_ACTIVE.load(Acquire);
            if !tap && !appkit && !hid && start.elapsed() >= Duration::from_secs(4) {
                stop_worker(FAILED);
                break;
            }
            Packet::Pulse {tap, appkit, hid, devices:HID_DEVICE_COUNT.load(Relaxed)}
        } else {
            match rx.recv_timeout((next-now).min(Duration::from_millis(100))) {
                Ok(event) => Packet::Input(event,super::super::is_live_pen_active()),
                Err(mpsc::RecvTimeoutError::Timeout) => continue,
                Err(_) => {stop_worker(FAILED);break;}
            }
        };
        line.clear();
        if serde_json::to_writer(&mut line, &msg).is_err() {stop_worker(FAILED);break;}
        line.push(b'\n');
        if pipe.write_all(&line).is_err() {stop_worker(DONE);break;}
    }
}
