//! A language model that runs on this computer, as a program of its own (llama.cpp) that only plumari can
//! reach. Model and program are fetched once, after the person asked for it, and must match the
//! checksums below. The model runs while it is needed and ends after a few minutes without a question.
//! Knows nothing about windows or pages, see ai.rs for that.

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    net::TcpListener,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        mpsc::{self, RecvTimeoutError},
        Arc, Mutex, MutexGuard,
    },
    thread,
    time::{Duration, Instant},
};

/// A file that is fetched. Address, size and checksum belong together: change all three or none.
pub struct Part {
    pub url: &'static str,
    pub bytes: u64,
    pub sha256: &'static str,
}

#[derive(Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Why {
    Network,
    Disk,
    Start,
}

#[derive(Clone, Copy, PartialEq)]
enum Status {
    Rest,
    Loading,
    Failed(Why),
}

/// What the page sees, the same shape as AiState in web/platform/ai.ts.
#[derive(Serialize, Clone)]
#[serde(tag = "is", rename_all = "lowercase")]
pub enum State {
    None,
    Off {
        bytes: u64,
        #[serde(skip_serializing_if = "Option::is_none")]
        need: Option<&'static str>,
    },
    Loading {
        done: u64,
        bytes: u64,
    },
    Ready {
        bytes: u64,
        /// plumari and plumari Test are both on this computer and use the same files.
        shared: bool,
        /// Belongs to a plumari installed another way, so it cannot be deleted from here.
        lent: bool,
    },
    Failed {
        why: Why,
        bytes: u64,
    },
}

/// What the network hands over: first whether it goes on where the file ends, then the bytes.
enum Bit {
    Start(bool),
    Data(Vec<u8>),
}

struct Server {
    child: Child,
    port: u16,
    key: String,
    used: Instant,
}

/// Where things are. `dir` is the same for plumari and plumari Test, so nothing is fetched twice.
pub struct Places {
    pub dir: PathBuf,
    /// Of this app alone: which program it started, and what that said.
    pub own: PathBuf,
    /// Where plumari Test kept a copy of its own until 0.7.0.
    pub old: PathBuf,
    /// The version from the Microsoft Store brings the program along, next to its own.
    pub packed: Option<PathBuf>,
    /// The folder of a plumari installed another way. Its model is used, but never changed or deleted.
    pub lent: Option<PathBuf>,
}

pub struct Model {
    dir: PathBuf,
    own: PathBuf,
    old: PathBuf,
    packed: Option<PathBuf>,
    lent: Option<PathBuf>,
    model: &'static Part,
    engine: Option<&'static Part>,
    changed: Box<dyn Fn() + Send + Sync>,
    status: Mutex<Status>,
    done: AtomicU64,
    stop: AtomicBool,
    following: AtomicBool,
    server: Mutex<Option<Server>>,
}

/// Without a single byte for this long the connection counts as broken, and fetch() tries again.
const SILENCE: Duration = Duration::from_secs(if cfg!(test) { 1 } else { 30 });
/// How often somebody who waits looks whether the person has pressed stop.
const LOOK: Duration = Duration::from_millis(200);
/// How long remove() waits for that.
const PATIENCE: Duration = Duration::from_secs(if cfg!(test) { 1 } else { 20 });
const IDLE: Duration = Duration::from_secs(5 * 60);
/// Room for the instructions and the longest rule, with some to spare.
const CONTEXT: &str = "8192";
/// 16 GB, as computers with that much report it.
const MEMORY: u64 = 14_500_000_000;

fn own<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

impl Model {
    pub fn new(at: Places, model: &'static Part, engine: Option<&'static Part>, changed: Box<dyn Fn() + Send + Sync>) -> Arc<Self> {
        Arc::new(Self { dir: at.dir, own: at.own, old: at.old, packed: at.packed, lent: at.lent, model, engine, changed, status: Mutex::new(Status::Rest), done: AtomicU64::new(0), stop: AtomicBool::new(false), following: AtomicBool::new(false), server: Mutex::new(None) })
    }

    fn weights(&self) -> PathBuf {
        // Named after its content, so a newer model never meets the older file.
        let name = format!("{}.gguf", &self.model.sha256[..16]);
        let lent = self.lent.as_ref().map(|d| d.join(&name)).filter(|p| fs::metadata(p).is_ok_and(|m| m.len() == self.model.bytes));
        lent.unwrap_or_else(|| self.dir.join(name))
    }
    /// What has to be fetched for the program: nothing, when plumari brought it along.
    fn program_bytes(&self) -> u64 {
        if self.packed.is_some() { 0 } else { self.engine.map_or(0, |e| e.bytes) }
    }
    fn program_dir(&self) -> Option<PathBuf> {
        if let Some(dir) = &self.packed {
            return Some(dir.clone());
        }
        Some(self.dir.join(format!("engine-{}", &self.engine?.sha256[..16])))
    }
    fn program(&self) -> Option<PathBuf> {
        fn find(dir: &Path, name: &str, deep: u8) -> Option<PathBuf> {
            let here = dir.join(name);
            if here.is_file() {
                return Some(here);
            }
            if deep == 0 {
                return None;
            }
            fs::read_dir(dir).ok()?.flatten().filter(|e| e.path().is_dir()).find_map(|e| find(&e.path(), name, deep - 1))
        }
        find(&self.program_dir()?, if cfg!(windows) { "llama-server.exe" } else { "llama-server" }, 3)
    }
    fn there(&self) -> bool {
        self.program().is_some() && fs::metadata(self.weights()).is_ok_and(|m| m.len() == self.model.bytes)
    }

    /// Takes over what plumari Test fetched into its own folder, and drops what is there twice. A file only
    /// ever got its name after its checksum was right, so name and size say enough.
    pub fn adopt(&self) {
        let whole = |p: &Path| fs::metadata(p).is_ok_and(|m| m.len() == self.model.bytes);
        let name = self.weights();
        let Some(name) = name.file_name() else { return };
        let (from, to) = (self.old.join(name), self.weights());
        let _ = fs::create_dir_all(&self.dir);
        let Some(_lock) = self.lock() else { return };
        if whole(&from) && !whole(&to) {
            let _ = fs::rename(&from, &to);
        }
        if let (None, Some(to)) = (self.program(), self.program_dir()) {
            let _ = to.file_name().map(|n| fs::rename(self.old.join(n), &to));
        }
        if self.there() {
            let _ = fs::remove_file(to.with_extension("part"));
            let _ = fs::remove_file(from.with_extension("part"));
            let _ = fs::remove_file(from);
            let _ = self.program_dir().and_then(|p| Some(fs::remove_dir_all(self.old.join(p.file_name()?))));
        }
    }

    /// Only one app fetches at a time. The system lets go of this when the app ends, however that happens.
    fn lock(&self) -> Option<File> {
        let file = OpenOptions::new().create(true).truncate(false).write(true).open(self.dir.join("lock")).ok()?;
        // Another app that only looks holds it for a moment.
        for _ in 0..10 {
            if file.try_lock().is_ok() {
                return Some(file);
            }
            thread::sleep(Duration::from_millis(50));
        }
        None
    }
    /// The other app is fetching right now.
    fn busy(&self) -> bool {
        OpenOptions::new().write(true).open(self.dir.join("lock")).is_ok_and(|f| matches!(f.try_lock_shared(), Err(fs::TryLockError::WouldBlock)))
    }
    /// Tells the page how far the other app is.
    fn follow(self: &Arc<Self>) {
        if self.following.swap(true, Ordering::Relaxed) {
            return;
        }
        let me = self.clone();
        thread::spawn(move || {
            while me.busy() {
                thread::sleep(Duration::from_secs(1));
                (me.changed)();
            }
            me.following.store(false, Ordering::Relaxed);
            (me.changed)();
        });
    }
    fn stopped(&self) -> bool {
        self.stop.load(Ordering::Relaxed) || self.dir.join("halt").exists()
    }

    pub fn state(self: &Arc<Self>) -> State {
        if self.engine.is_none() {
            return State::None;
        }
        let bytes = self.model.bytes + self.program_bytes();
        let status = *own(&self.status);
        match status {
            Status::Loading => State::Loading { done: self.done.load(Ordering::Relaxed), bytes },
            // Even after a failure here: the other app may have fetched it since.
            Status::Rest | Status::Failed(Why::Network | Why::Disk) if self.there() => State::Ready { bytes, shared: self.old.parent().is_some_and(Path::exists), lent: !self.weights().starts_with(&self.dir) },
            Status::Rest | Status::Failed(_) if self.busy() => {
                self.follow();
                State::Loading { done: self.partly(), bytes }
            }
            Status::Failed(why) => State::Failed { why, bytes },
            Status::Rest => State::Off {
                bytes,
                need: if memory().is_some_and(|m| m < MEMORY) {
                    Some("memory")
                } else if room(&self.dir).is_some_and(|r| r + self.partly() < bytes + bytes / 10) {
                    Some("disk")
                } else {
                    None
                },
            },
        }
    }
    fn partly(&self) -> u64 {
        fs::metadata(self.weights().with_extension("part")).map_or(0, |m| m.len())
    }
    fn set(&self, s: Status) {
        *own(&self.status) = s;
        (self.changed)();
    }

    /// Fetches what is missing, in the background. A second call while it runs does nothing.
    pub fn load(self: &Arc<Self>) {
        {
            let mut s = own(&self.status);
            if *s == Status::Loading {
                return;
            }
            *s = Status::Loading;
        }
        self.stop.store(false, Ordering::Relaxed);
        self.done.store(self.partly(), Ordering::Relaxed);
        (self.changed)();
        let me = self.clone();
        thread::spawn(move || {
            let end = me.fetch_all();
            me.set(match end {
                Ok(()) => Status::Rest,
                Err(_) if me.stopped() || me.busy() => Status::Rest,
                Err(why) => Status::Failed(why),
            });
        });
    }
    pub fn halt(&self) {
        self.stop.store(true, Ordering::Relaxed);
        // The other app sees this file and stops too.
        if *own(&self.status) != Status::Loading && self.busy() {
            let _ = File::create(self.dir.join("halt"));
        }
    }
    /// Ends everything and gives the space back, for both apps.
    pub fn remove(&self) -> Result<(), String> {
        self.halt();
        self.end();
        // Nothing is deleted under a download or a question that is still running, here or in the other app.
        let from = Instant::now();
        let mut slot = loop {
            if *own(&self.status) != Status::Loading && !self.busy() {
                if let Ok(slot) = self.server.try_lock() {
                    break slot;
                }
            }
            if from.elapsed() > PATIENCE {
                return Err("still in use".into());
            }
            thread::sleep(LOOK / 2);
        };
        kill(&mut slot);
        let gone = if self.dir.exists() { fs::remove_dir_all(&self.dir).map_err(|e| e.to_string()) } else { Ok(()) };
        self.set(Status::Rest);
        gone
    }

    fn fetch_all(&self) -> Result<(), Why> {
        fs::create_dir_all(&self.dir).map_err(|_| Why::Disk)?;
        let engine = self.engine.ok_or(Why::Start)?;
        let _lock = self.lock().ok_or(Why::Disk)?;
        let _ = fs::remove_file(self.dir.join("halt"));
        // The small one first: if this computer cannot use it, nobody waits for the large one.
        if self.program().is_none() {
            // Part of the package. If it is gone, the package is damaged, and fetching would not repair it.
            if self.packed.is_some() {
                return Err(Why::Start);
            }
            let pack = self.dir.join("engine.pack");
            self.fetch(engine, &pack, 0)?;
            let (to, tmp) = (self.program_dir().ok_or(Why::Start)?, self.dir.join("engine.tmp"));
            let _ = fs::remove_dir_all(&tmp);
            let _ = fs::remove_dir_all(&to);
            fs::create_dir_all(&tmp).map_err(|_| Why::Disk)?;
            // Windows has had tar since 2018, and it opens zip files too.
            let tar = if cfg!(windows) { format!("{}\\System32\\tar.exe", std::env::var("SystemRoot").unwrap_or("C:\\Windows".into())) } else { "/usr/bin/tar".into() };
            let done = quiet(Command::new(tar).arg("-xf").arg(&pack).arg("-C").arg(&tmp)).status();
            if !done.is_ok_and(|s| s.success()) || fs::rename(&tmp, &to).is_err() || self.program().is_none() {
                return Err(Why::Disk);
            }
            let _ = fs::remove_file(pack);
        }
        // Windows without the Visual C++ runtime cannot start it, for example.
        if !runner(&self.program().ok_or(Why::Start)?).arg("--version").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status().is_ok_and(|s| s.success()) {
            return Err(Why::Start);
        }
        if !self.there() {
            self.fetch(self.model, &self.weights(), self.program_bytes())?;
        }
        Ok(())
    }

    /// Continues where an earlier try ended. The file gets its name only after its checksum was right.
    fn fetch(&self, part: &Part, to: &Path, before: u64) -> Result<(), Why> {
        let tmp = to.with_extension("part");
        let net = reqwest::blocking::Client::builder().connect_timeout(Duration::from_secs(20)).timeout(SILENCE).build().map_err(|_| Why::Network)?;
        let mut tries = 0;
        loop {
            let mut at = fs::metadata(&tmp).map_or(0, |m| m.len());
            if at > part.bytes {
                fs::remove_file(&tmp).map_err(|_| Why::Disk)?;
                at = 0;
            }
            if at == part.bytes {
                break;
            }
            let start = at;
            let got = self.piece(&net, part, &tmp, &mut at, before);
            if self.stopped() || got == Err(Why::Disk) {
                return Err(Why::Disk);
            }
            if at < part.bytes {
                // A short break of the network is nobody's business. Without any progress it is.
                tries = if at > start { 0 } else { tries + 1 };
                if tries >= 5 {
                    return Err(Why::Network);
                }
                for _ in 0..(10 << tries) {
                    if self.stopped() {
                        return Err(Why::Network);
                    }
                    thread::sleep(Duration::from_millis(100));
                }
            }
        }
        // Reading 4 GB takes a while, so this can be stopped too. What is there stays for the next time.
        if checksum(&tmp, || self.stopped()).map_err(|_| Why::Disk)? != part.sha256 {
            let _ = fs::remove_file(&tmp);
            return Err(Why::Network);
        }
        fs::rename(&tmp, to).map_err(|_| Why::Disk)
    }
    fn piece(&self, net: &reqwest::blocking::Client, part: &Part, tmp: &Path, at: &mut u64, before: u64) -> Result<(), Why> {
        let mut ask = net.get(part.url);
        if *at > 0 {
            ask = ask.header("Range", format!("bytes={at}-"));
        }
        // The network has a thread of its own, because nothing can interrupt it while it waits for a server
        // that says nothing. It never touches the files, so after a stop it may end whenever it likes.
        let (give, take) = mpsc::sync_channel::<Result<Bit, ()>>(4);
        thread::spawn(move || {
            let Ok(mut r) = ask.send().and_then(|r| r.error_for_status()) else { return drop(give.send(Err(()))) };
            if give.send(Ok(Bit::Start(r.status().as_u16() == 206))).is_err() {
                return;
            }
            let mut buf = vec![0; 1 << 18];
            loop {
                let bit = match r.read(&mut buf) {
                    Ok(0) => return,
                    Ok(n) => Ok(Bit::Data(buf[..n].to_vec())),
                    Err(_) => Err(()),
                };
                let end = bit.is_err();
                if give.send(bit).is_err() || end {
                    return;
                }
            }
        });
        let next = || loop {
            if self.stopped() {
                return Err(Why::Network);
            }
            match take.recv_timeout(LOOK) {
                Ok(bit) => return bit.map(Some).map_err(|_| Why::Network),
                Err(RecvTimeoutError::Disconnected) => return Ok(None),
                Err(RecvTimeoutError::Timeout) => {}
            }
        };
        let Some(Bit::Start(goes_on)) = next()? else { return Err(Why::Network) };
        if !goes_on {
            *at = 0;
        }
        let mut file = OpenOptions::new().create(true).write(true).append(goes_on).truncate(!goes_on).open(tmp).map_err(|_| Why::Disk)?;
        let mut told = Instant::now();
        while let Some(bit) = next()? {
            let Bit::Data(data) = bit else { continue };
            if *at + data.len() as u64 > part.bytes {
                return Err(Why::Network);
            }
            file.write_all(&data).map_err(|_| Why::Disk)?;
            *at += data.len() as u64;
            self.done.store(before + *at, Ordering::Relaxed);
            if told.elapsed() > Duration::from_millis(700) {
                told = Instant::now();
                (self.changed)();
            }
        }
        Ok(())
    }

    /// One answer in the shape of the grammar. Starts the model when it is not running.
    pub fn ask(self: &Arc<Self>, system: &str, user: &str, grammar: &str) -> Result<String, String> {
        // Held until the answer is there: one question at a time.
        let mut slot = own(&self.server);
        if slot.as_mut().is_some_and(|s| !matches!(s.child.try_wait(), Ok(None))) {
            *slot = None;
        }
        if slot.is_none() {
            if !self.there() {
                return Err("not loaded".into());
            }
            match self.start() {
                Ok(s) => {
                    self.instruct(&s, system);
                    *slot = Some(s);
                }
                Err(e) => {
                    self.set(Status::Failed(Why::Start));
                    return Err(e);
                }
            }
            self.watch();
        }
        let s = slot.as_mut().ok_or("not running")?;
        let body = serde_json::json!({
            "messages": [{ "role": "system", "content": system }, { "role": "user", "content": user }],
            "temperature": 0, "max_tokens": 400, "cache_prompt": true, "grammar": grammar,
            "chat_template_kwargs": { "enable_thinking": false },
        });
        let answer = (|| {
            let r = local(Duration::from_secs(300))?.post(format!("http://127.0.0.1:{}/v1/chat/completions", s.port)).bearer_auth(&s.key).header("Content-Type", "application/json").body(body.to_string()).send()?.error_for_status()?;
            r.text()
        })()
        .map_err(|e| e.to_string());
        s.used = Instant::now();
        let v: serde_json::Value = serde_json::from_str(&answer?).map_err(|e| e.to_string())?;
        Ok(v["choices"][0]["message"]["content"].as_str().ok_or("no answer")?.to_owned())
    }

    /// Working through the instructions takes most of the time of the first question, up to a minute without
    /// a graphics chip. The state after that is kept in a file, so it happens once and not at every start.
    /// Only the instructions are in it, nothing people wrote. If any of this fails, questions are just slower.
    fn instruct(&self, s: &Server, system: &str) {
        let mark: String = Sha256::digest(system.as_bytes()).iter().take(8).map(|b| format!("{b:02x}")).collect();
        let name = format!("read-{mark}.bin");
        let post = |path: &str, body: serde_json::Value| {
            local(Duration::from_secs(300)).and_then(|c| c.post(format!("http://127.0.0.1:{}{path}", s.port)).bearer_auth(&s.key).header("Content-Type", "application/json").body(body.to_string()).send()).is_ok_and(|r| r.status().is_success())
        };
        let file = self.dir.join(&name);
        if file.is_file() {
            if post("/slots/0?action=restore", serde_json::json!({ "filename": name })) {
                return;
            }
            let _ = fs::remove_file(&file);
        }
        // Those of an earlier version are of no use any more.
        for old in fs::read_dir(&self.dir).into_iter().flatten().flatten() {
            let n = old.file_name();
            let n = n.to_string_lossy();
            if n.starts_with("read-") && n.ends_with(".bin") {
                let _ = fs::remove_file(old.path());
            }
        }
        let read = post("/v1/chat/completions", serde_json::json!({
            "messages": [{ "role": "system", "content": system }, { "role": "user", "content": "" }],
            "temperature": 0, "max_tokens": 1, "cache_prompt": true, "chat_template_kwargs": { "enable_thinking": false },
        }));
        if read && room(&self.dir).is_some_and(|r| r > 1 << 30) {
            post("/slots/0?action=save", serde_json::json!({ "filename": name }));
        }
    }

    fn start(&self) -> Result<Server, String> {
        let program = self.program().ok_or("no program")?;
        let port = TcpListener::bind("127.0.0.1:0").and_then(|l| l.local_addr()).map_err(|e| e.to_string())?.port();
        // Web pages can reach local ports too. Without this key they get no answer.
        let key = secret()?;
        // From here on this file names the child of this app or is not there, see end_old().
        let _ = fs::remove_file(self.own.join("engine.pid"));
        fs::create_dir_all(&self.own).map_err(|e| e.to_string())?;
        let log = File::create(self.own.join("engine.log")).map_err(|e| e.to_string())?;
        let mut cmd = runner(&program);
        cmd.arg("-m").arg(self.weights()).args(["--host", "127.0.0.1", "--port", &port.to_string(), "-c", CONTEXT, "-np", "1", "--reasoning-budget", "0", "--slot-save-path"]).arg(&self.dir);
        cmd.env("LLAMA_API_KEY", &key).current_dir(program.parent().unwrap_or(&self.dir)).stdin(Stdio::null()).stdout(Stdio::null()).stderr(log);
        let mut child = cmd.spawn().map_err(|e| e.to_string())?;
        let _ = fs::write(self.own.join("engine.pid"), child.id().to_string());
        #[cfg(windows)]
        tie(&child);
        let from = Instant::now();
        while from.elapsed() < Duration::from_secs(180) {
            if !matches!(child.try_wait(), Ok(None)) {
                return Err("the program ended".into());
            }
            let up = local(Duration::from_secs(2)).and_then(|c| c.get(format!("http://127.0.0.1:{port}/health")).send()).is_ok_and(|r| r.status().is_success());
            if up {
                return Ok(Server { child, port, key, used: Instant::now() });
            }
            thread::sleep(Duration::from_millis(250));
        }
        let _ = child.kill();
        let _ = child.wait();
        Err("did not start in time".into())
    }
    /// The model takes several gigabytes of memory, so it does not stay longer than needed.
    fn watch(self: &Arc<Self>) {
        let me = Arc::downgrade(self);
        thread::spawn(move || loop {
            thread::sleep(Duration::from_secs(20));
            let Some(me) = me.upgrade() else { return };
            let mut slot = own(&me.server);
            match slot.as_ref() {
                None => return,
                Some(s) if s.used.elapsed() > IDLE => {
                    kill(&mut slot);
                    return;
                }
                _ => {}
            }
        });
    }
    /// Called when plumari quits. Does not wait for a question that is being answered.
    pub fn end(&self) {
        match self.server.try_lock() {
            Ok(mut slot) => kill(&mut slot),
            Err(_) => self.end_old(),
        }
    }
    /// If plumari was ended by force, the program of that time may still be there.
    pub fn end_old(&self) {
        let file = self.own.join("engine.pid");
        let Some(pid) = fs::read_to_string(&file).ok().and_then(|s| s.trim().parse::<u32>().ok()) else { return };
        #[cfg(unix)]
        {
            // The number may belong to another program by now.
            let who = Command::new("/bin/ps").args(["-p", &pid.to_string(), "-o", "command="]).output();
            let ours = |o: &str| [&self.dir, &self.own].iter().any(|d| o.contains(&*d.to_string_lossy()));
            if who.is_ok_and(|o| ours(&String::from_utf8_lossy(&o.stdout))) {
                let _ = Command::new("/bin/kill").arg(pid.to_string()).status();
            }
        }
        // On Windows the program ends together with plumari, see tie().
        #[cfg(windows)]
        let _ = pid;
        let _ = fs::remove_file(file);
    }
}

fn kill(slot: &mut Option<Server>) {
    if let Some(mut s) = slot.take() {
        let _ = s.child.kill();
        let _ = s.child.wait();
    }
}

/// For the own program on this computer, so no proxy.
fn local(wait: Duration) -> reqwest::Result<reqwest::blocking::Client> {
    reqwest::blocking::Client::builder().no_proxy().timeout(wait).build()
}

/// 128 random bits from the system.
fn secret() -> Result<String, String> {
    let mut b = [0u8; 16];
    getrandom::fill(&mut b).map_err(|e| e.to_string())?;
    Ok(b.iter().map(|b| format!("{b:02x}")).collect())
}

fn checksum(p: &Path, stop: impl Fn() -> bool) -> std::io::Result<String> {
    let (mut f, mut h, mut buf) = (File::open(p)?, Sha256::new(), vec![0; 1 << 20]);
    loop {
        if stop() {
            return Err(std::io::ErrorKind::Interrupted.into());
        }
        match f.read(&mut buf)? {
            0 => return Ok(h.finalize().iter().map(|b| format!("{b:02x}")).collect()),
            n => h.update(&buf[..n]),
        }
    }
}

/// No black window on Windows, no libraries of the AppImage on Linux.
fn quiet(c: &mut Command) -> &mut Command {
    #[cfg(target_os = "linux")]
    crate::linux::outside(c);
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(c, windows_sys::Win32::System::Threading::CREATE_NO_WINDOW | windows_sys::Win32::System::Threading::BELOW_NORMAL_PRIORITY_CLASS);
    c
}

fn runner(program: &Path) -> Command {
    let mut c = Command::new(program);
    quiet(&mut c);
    #[cfg(target_os = "linux")]
    crate::linux::lend(&mut c);
    c
}

/// Windows ends the child when plumari ends, however that happens.
#[cfg(windows)]
fn tie(child: &Child) {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::System::JobObjects::*;
    unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if job.is_null() {
            return;
        }
        let mut rules: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
        rules.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(job, JobObjectExtendedLimitInformation, (&raw const rules).cast(), std::mem::size_of_val(&rules) as u32);
        AssignProcessToJobObject(job, child.as_raw_handle().cast());
        // The handle stays open on purpose: closing it is what ends the child.
    }
}

/// Bytes of memory in this computer.
fn memory() -> Option<u64> {
    #[cfg(target_os = "macos")]
    return String::from_utf8(Command::new("/usr/sbin/sysctl").args(["-n", "hw.memsize"]).output().ok()?.stdout).ok()?.trim().parse().ok();
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
        let mut m: MEMORYSTATUSEX = std::mem::zeroed();
        m.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
        return (GlobalMemoryStatusEx(&mut m) != 0).then_some(m.ullTotalPhys);
    }
    #[cfg(target_os = "linux")]
    return fs::read_to_string("/proc/meminfo").ok()?.lines().find_map(|l| l.strip_prefix("MemTotal:"))?.split_whitespace().next()?.parse::<u64>().ok().map(|k| k * 1024);
}

/// Free bytes on the disk that holds this folder, or its nearest parent that exists.
fn room(dir: &Path) -> Option<u64> {
    let dir = dir.ancestors().find(|d| d.exists())?;
    #[cfg(unix)]
    {
        let out = Command::new("/bin/df").arg("-Pk").arg(dir).output().ok()?;
        String::from_utf8_lossy(&out.stdout).lines().nth(1)?.split_whitespace().nth(3)?.parse::<u64>().ok().map(|k| k * 1024)
    }
    #[cfg(windows)]
    unsafe {
        use std::os::windows::ffi::OsStrExt;
        let path: Vec<u16> = dir.as_os_str().encode_wide().chain([0]).collect();
        let mut free = 0u64;
        (windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(path.as_ptr(), &mut free, std::ptr::null_mut(), std::ptr::null_mut()) != 0).then_some(free)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    static MODEL: Part = Part { url: "", bytes: 5, sha256: "0123456789abcdef0" };
    static ENGINE: Part = Part { url: "", bytes: 3, sha256: "fedcba98765432100" };

    fn two(name: &str) -> (PathBuf, Arc<Model>, Arc<Model>) {
        let base = std::env::temp_dir().join(format!("plumari-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let (real, test) = (base.join("real/model"), base.join("test/model"));
        let app = |own: &PathBuf| Model::new(Places { dir: real.clone(), own: own.clone(), old: test.clone(), packed: None, lent: None }, &MODEL, Some(&ENGINE), Box::new(|| {}));
        (base.clone(), app(&real), app(&test))
    }
    fn put(dir: &Path) {
        let bin = dir.join("engine-fedcba9876543210/b");
        fs::create_dir_all(&bin).unwrap();
        fs::write(bin.join(if cfg!(windows) { "llama-server.exe" } else { "llama-server" }), "x").unwrap();
        fs::write(dir.join("0123456789abcdef.gguf"), "12345").unwrap();
    }

    #[test]
    fn takes_over_the_old_copy() {
        let (base, real, test) = two("move");
        put(&base.join("test/model"));
        assert!(matches!(real.state(), State::Off { .. }));
        test.adopt();
        assert!(matches!(real.state(), State::Ready { shared: true, lent: false, .. }));
        assert!(!base.join("test/model/0123456789abcdef.gguf").exists());
        fs::remove_dir_all(base).unwrap();
    }
    #[test]
    fn from_the_store_borrows_and_never_deletes() {
        let base = std::env::temp_dir().join(format!("plumari-lent-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let (mine, theirs, packed) = (base.join("store/model"), base.join("real/model"), base.join("package/engine"));
        let app = || Model::new(Places { dir: mine.clone(), own: mine.clone(), old: mine.clone(), packed: Some(packed.clone()), lent: Some(theirs.clone()) }, &MODEL, Some(&ENGINE), Box::new(|| {}));
        fs::create_dir_all(&packed).unwrap();
        fs::write(packed.join(if cfg!(windows) { "llama-server.exe" } else { "llama-server" }), "x").unwrap();
        // Only the model is still to be fetched.
        assert!(matches!(app().state(), State::Off { bytes: 5, .. }));
        put(&theirs);
        let m = app();
        assert!(matches!(m.state(), State::Ready { lent: true, .. }));
        m.remove().unwrap();
        assert!(theirs.join("0123456789abcdef.gguf").exists() && packed.exists());
        fs::remove_dir_all(base).unwrap();
    }
    #[test]
    fn keeps_one_of_two() {
        let (base, real, test) = two("twice");
        put(&base.join("test/model"));
        put(&base.join("real/model"));
        test.adopt();
        assert!(matches!(real.state(), State::Ready { .. }));
        assert_eq!(fs::read_dir(base.join("test/model")).unwrap().count(), 0);
        test.remove().unwrap();
        assert!(matches!(real.state(), State::Off { .. }));
        fs::remove_dir_all(base).unwrap();
    }
    #[test]
    fn ignores_an_incomplete_copy() {
        let (base, real, test) = two("part");
        put(&base.join("test/model"));
        fs::write(base.join("test/model/0123456789abcdef.gguf"), "123").unwrap();
        test.adopt();
        assert!(!matches!(real.state(), State::Ready { .. }));
        fs::remove_dir_all(base).unwrap();
    }
    #[test]
    fn one_fetches_and_the_other_can_stop_it() {
        let (base, real, test) = two("lock");
        fs::create_dir_all(base.join("real/model")).unwrap();
        fs::write(base.join("real/model/0123456789abcdef.part"), "12").unwrap();
        let lock = real.lock().unwrap();
        assert!(matches!(test.state(), State::Loading { done: 2, .. }));
        assert!(test.lock().is_none());
        assert!(!real.stopped());
        test.halt();
        assert!(real.stopped());
        drop(lock);
        assert!(matches!(test.state(), State::Off { .. }));
        fs::remove_dir_all(base).unwrap();
    }

    /// Answers one connection after the other: how many bytes before it says nothing more. Goes on where asked to.
    fn server(body: &'static [u8], silent_after: &'static [usize]) -> &'static Part {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/x", l.local_addr().unwrap());
        thread::spawn(move || {
            let mut open = vec![];
            for (n, c) in l.incoming().enumerate() {
                let mut c = c.unwrap();
                let (mut ask, mut b) = (String::new(), [0; 1]);
                while !ask.ends_with("\r\n\r\n") && c.read(&mut b).unwrap_or(0) > 0 {
                    ask.push(b[0] as char);
                }
                let from = ask.to_lowercase().split("bytes=").nth(1).and_then(|s| s.split('-').next()?.parse().ok()).unwrap_or(0usize);
                let rest = &body[from..];
                let part = &rest[..silent_after.get(n).map_or(rest.len(), |s| (*s).min(rest.len()))];
                let _ = write!(c, "HTTP/1.1 {}\r\nContent-Length: {}\r\n\r\n", if from > 0 { "206 Partial Content" } else { "200 OK" }, rest.len());
                let _ = c.write_all(part);
                open.push(c);
            }
        });
        let sum: String = Sha256::digest(body).iter().map(|b| format!("{b:02x}")).collect();
        Box::leak(Box::new(Part { url: url.leak(), bytes: body.len() as u64, sha256: sum.leak() }))
    }
    fn wait(what: impl Fn() -> bool) -> Duration {
        let from = Instant::now();
        while !what() {
            assert!(from.elapsed() < Duration::from_secs(10), "waited too long");
            thread::sleep(Duration::from_millis(10));
        }
        from.elapsed()
    }
    fn fetching(name: &str, engine: &'static Part) -> (PathBuf, Arc<Model>) {
        let base = std::env::temp_dir().join(format!("plumari-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        (base.clone(), Model::new(Places { dir: base.join("m"), own: base.join("o"), old: base.join("t"), packed: None, lent: None }, &MODEL, Some(engine), Box::new(|| {})))
    }

    #[test]
    fn goes_on_after_a_silent_connection() {
        let part = server(b"0123456789", &[4]);
        let (base, m) = fetching("silent", part);
        fs::create_dir_all(&m.dir).unwrap();
        let to = m.dir.join("x.gguf");
        assert!(m.fetch(part, &to, 0).is_ok());
        assert_eq!(fs::read(&to).unwrap(), b"0123456789");
        fs::remove_dir_all(base).unwrap();
    }
    #[test]
    fn stops_and_deletes_while_the_server_is_silent() {
        for after in [&[4usize; 9], &[0; 9]] {
            let (base, m) = fetching(&format!("stop{}", after[0]), server(b"0123456789", after));
            m.load();
            wait(|| m.done.load(Ordering::Relaxed) == after[0] as u64 && m.busy());
            m.halt();
            assert!(wait(|| matches!(m.state(), State::Off { .. })) < Duration::from_millis(900));
            m.load();
            assert!(matches!(m.state(), State::Loading { .. }));
            m.remove().unwrap();
            assert!(!m.dir.exists());
            // And it can start again afterwards.
            m.load();
            wait(|| m.busy());
            m.remove().unwrap();
            let _ = fs::remove_dir_all(base);
        }
    }
    #[test]
    fn deletes_nothing_that_is_in_use() {
        let (base, real, test) = two("use");
        put(&base.join("real/model"));
        let other = real.lock().unwrap();
        assert!(test.remove().is_err());
        drop(other);
        let question = own(&real.server);
        assert!(real.remove().is_err());
        assert!(matches!(test.state(), State::Ready { .. }));
        drop(question);
        real.remove().unwrap();
        assert!(!base.join("real/model").exists());
        fs::remove_dir_all(base).unwrap();
    }
    #[test]
    fn every_secret_is_new() {
        let (a, b) = (secret().unwrap(), secret().unwrap());
        assert_eq!(a.len(), 32);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, b);
    }
}
