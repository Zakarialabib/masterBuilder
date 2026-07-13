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
        g.entry(queue.to_string()).or_default().push_back(job.clone());
        job
    }

    pub fn dequeue(&self, queue: &str) -> Option<Job> {
        let mut g = self.inner.lock();
        g.get_mut(queue).and_then(|q| q.pop_front())
    }

    pub fn pending(&self, queue: &str) -> usize {
        self.inner.lock().get(queue).map(|q| q.len()).unwrap_or(0)
    }
}
