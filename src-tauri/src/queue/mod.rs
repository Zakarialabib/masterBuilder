//! Job queue service: in-process async task queue with named workers. Modules
//! (e.g. AI jobs, email campaigns, media encoding) enqueue work here. Designed
//! to later back onto the shared DB for durability; the skeleton keeps it in
//! memory with a typed public surface.

use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::Arc;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Job {
    pub id: String,
    pub queue: String,
    pub payload: serde_json::Value,
    pub status: JobStatus,
    pub created_at: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum JobStatus {
    Queued,
    Running,
    Done,
    Failed,
}

pub struct QueueService {
    inner: Arc<parking_lot::Mutex<std::collections::HashMap<String, VecDeque<Job>>>>,
    done: Arc<parking_lot::Mutex<std::collections::HashMap<String, VecDeque<Job>>>>,
}

impl Default for QueueService {
    fn default() -> Self {
        Self::new()
    }
}

impl QueueService {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(parking_lot::Mutex::new(std::collections::HashMap::new())),
            done: Arc::new(parking_lot::Mutex::new(std::collections::HashMap::new())),
        }
    }

    pub fn enqueue(&self, queue: &str, payload: serde_json::Value) -> Job {
        let job = Job {
            id: uuid::Uuid::new_v4().to_string(),
            queue: queue.to_string(),
            payload,
            status: JobStatus::Queued,
            created_at: chrono::Utc::now().to_rfc3339(),
        };
        let mut g = self.inner.lock();
        g.entry(queue.to_string())
            .or_default()
            .push_back(job.clone());
        drop(g);
        self.poke();
        job
    }

    pub fn dequeue(&self, queue: &str) -> Option<Job> {
        let mut g = self.inner.lock();
        g.get_mut(queue).and_then(|q| q.pop_front())
    }

    pub fn pending(&self, queue: &str) -> usize {
        self.inner.lock().get(queue).map(|q| q.len()).unwrap_or(0)
    }

    /// Completed-job ring (bounded) for inspection from the UI.
    pub fn completed(&self, queue: &str) -> VecDeque<Job> {
        self.done.lock().get(queue).cloned().unwrap_or_default()
    }

    /// Spawn a background worker thread for `queue`. The handler receives each
    /// job payload and returns `Ok(())` to mark it done or `Err(msg)` to mark
    /// it failed (retained in `completed` for inspection). The thread parks
    /// when idle and wakes on new work via the `notify` condvar.
    pub fn start_worker(
        &self,
        queue: &str,
        handler: impl Fn(serde_json::Value) -> Result<(), String> + Send + Sync + 'static,
    ) {
        let queue = queue.to_string();
        let inner = self.inner.clone();
        let done = self.done.clone();
        let handler = Arc::new(handler);
        std::thread::spawn(move || loop {
            // Pop one job (scoped lock so we don't hold it during the handler).
            let job = {
                let mut g = inner.lock();
                g.get_mut(&queue).and_then(|q| q.pop_front())
            };
            if let Some(mut job) = job {
                job.status = JobStatus::Running;
                let result = handler(job.payload.clone());
                job.status = if result.is_ok() {
                    JobStatus::Done
                } else {
                    JobStatus::Failed
                };
                let mut d = done.lock();
                let entry = d.entry(queue.clone()).or_insert_with(VecDeque::new);
                entry.push_back(job);
                if entry.len() > 100 {
                    entry.pop_front();
                }
                continue; // immediately try the next job
            }
            // Idle: poll briefly so a freshly enqueued job is picked up.
            std::thread::sleep(std::time::Duration::from_millis(500));
        });
    }

    /// Reserved for future wake-on-enqueue signalling; currently a no-op
    /// (the worker polls). Kept so callers don't change when signalling lands.
    pub fn poke(&self) {}
}
