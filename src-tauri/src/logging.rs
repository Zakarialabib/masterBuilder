//! In-memory ring-buffer logger bridged to the frontend (mirrors `logging.json`).

use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub ts: String,            // ISO-8601
    pub level: String,         // TRACE|DEBUG|INFO|WARN|ERROR
    pub target: String,        // module path
    pub message: String,
    #[serde(default)]
    pub fields: std::collections::HashMap<String, String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct LogStats {
    /// Total entries currently retained in the ring buffer.
    pub total: usize,
    /// Count of ERROR-level entries retained.
    pub errors: usize,
    /// Count of WARN-level entries retained.
    pub warns: usize,
}

#[derive(Default)]
pub struct LogRingBuffer {
    inner: Mutex<VecDeque<LogEntry>>,
    cap: usize,
}

impl LogRingBuffer {
    pub fn new(cap: usize) -> Self {
        Self {
            inner: Mutex::new(VecDeque::with_capacity(cap)),
            cap,
        }
    }

    pub fn push(&self, entry: LogEntry) {
        let mut g = self.inner.lock();
        if g.len() >= self.cap {
            g.pop_front();
        }
        g.push_back(entry);
    }

    pub fn recent(&self, n: usize) -> Vec<LogEntry> {
        let g = self.inner.lock();
        g.iter().rev().take(n).cloned().collect()
    }

    pub fn clear(&self) {
        self.inner.lock().clear();
    }

    pub fn len(&self) -> usize {
        self.inner.lock().len()
    }

    /// Aggregate level counts for an at-a-glance health signal (recent errors
    /// / warnings) without shipping the whole buffer to the frontend.
    pub fn stats(&self) -> LogStats {
        let g = self.inner.lock();
        let mut stats = LogStats {
            total: g.len(),
            errors: 0,
            warns: 0,
        };
        for e in g.iter() {
            match e.level.as_str() {
                "ERROR" => stats.errors += 1,
                "WARN" => stats.warns += 1,
                _ => {}
            }
        }
        stats
    }
}

/// A `tracing` layer that mirrors records into the ring buffer.
pub struct RingLayer {
    pub buffer: std::sync::Arc<LogRingBuffer>,
}

impl<S: tracing::subscriber::Subscriber> tracing_subscriber::Layer<S> for RingLayer {
    fn on_event(
        &self,
        event: &tracing::Event<'_>,
        _ctx: tracing_subscriber::layer::Context<'_, S>,
    ) {
        let level = event.metadata().level().as_str().to_uppercase();
        let target = event.metadata().target().to_string();
        let mut fields = std::collections::HashMap::new();
        let mut message = String::new();
        let mut visitor = FieldVisitor {
            message: &mut message,
            fields: &mut fields,
        };
        event.record(&mut visitor);
        let ts = chrono::Utc::now().to_rfc3339();
        self.buffer.push(LogEntry {
            ts,
            level,
            target,
            message,
            fields,
        });
    }
}

struct FieldVisitor<'a> {
    message: &'a mut String,
    fields: &'a mut std::collections::HashMap<String, String>,
}
impl tracing::field::Visit for FieldVisitor<'_> {
    fn record_debug(&mut self, field: &tracing::field::Field, value: &dyn std::fmt::Debug) {
        if field.name() == "message" {
            *self.message = format!("{:?}", value);
        } else {
            self.fields
                .insert(field.name().to_string(), format!("{:?}", value));
        }
    }
}
