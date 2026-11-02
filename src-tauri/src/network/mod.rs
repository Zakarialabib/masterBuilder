//! Networking service: server-side fetch via `reqwest` so the webview never
//! hits CORS (mirrors the signage `proxy_content` pattern). Used by the
//! proxy_content IPC command and any module that needs off-window fetches.

use crate::error::AppError;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyContentResult {
    pub content_type: String,
    pub body: String,
    pub encoding: String, // "text" | "base64"
    pub cached: bool,
    pub etag: Option<String>,
}

pub struct NetworkService {
    client: reqwest::Client,
    // Simple in-memory ETag cache keyed by URL (mirrors signage proxy_content).
    cache: parking_lot::Mutex<std::collections::HashMap<String, Cached>>,
}

#[derive(Clone)]
struct Cached {
    body: String,
    encoding: String,
    content_type: String,
    etag: Option<String>,
    expires: std::time::Instant,
}

impl NetworkService {
    pub fn new() -> Self {
        Self {
            client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(30))
                .build()
                .unwrap_or_else(|_| reqwest::Client::new()),
            cache: parking_lot::Mutex::new(std::collections::HashMap::new()),
        }
    }

    /// POST JSON to an outbound webhook endpoint (used by the automation engine
    /// and webhook dispatch). Optional `secret` is sent as an `X-Webhook-Secret`
    /// header so receivers can verify authenticity. Timeouts are inherited from
    /// the shared 30s client.
    pub async fn http_post(
        &self,
        url: &str,
        body: &serde_json::Value,
        secret: Option<&str>,
    ) -> Result<(), AppError> {
        let mut req = self.client.post(url).json(body);
        if let Some(s) = secret {
            req = req.header("X-Webhook-Secret", s);
        }
        req.send()
            .await
            .map_err(|e| AppError::Network(e.to_string()))?
            .error_for_status()
            .map_err(|e| AppError::Network(e.to_string()))?;
        Ok(())
    }

    /// Fetch arbitrary content server-side, with an ETag conditional + TTL cache.
    pub async fn proxy_content(
        &self,
        url: &str,
        max_age: Option<u64>,
        force: bool,
    ) -> Result<ProxyContentResult, AppError> {
        let ttl = std::time::Duration::from_secs(max_age.unwrap_or(300));
        let cached = {
            let g = self.cache.lock();
            g.get(url).cloned()
        };
        let mut req = self.client.get(url);
        if let Some(c) = &cached {
            if !force && c.expires > std::time::Instant::now() {
                return Ok(ProxyContentResult {
                    content_type: c.content_type.clone(),
                    body: c.body.clone(),
                    encoding: c.encoding.clone(),
                    cached: true,
                    etag: c.etag.clone(),
                });
            }
            if let Some(etag) = &c.etag {
                req = req.header("If-None-Match", etag.clone());
            }
        }
        let resp = req.send().await?;
        if resp.status().as_u16() == 304 && cached.is_some() {
            // Not modified — refresh expiry and return cached body.
            let mut g = self.cache.lock();
            if let Some(c) = g.get_mut(url) {
                c.expires = std::time::Instant::now() + ttl;
            }
            let c = cached.unwrap();
            return Ok(ProxyContentResult {
                content_type: c.content_type,
                body: c.body,
                encoding: c.encoding,
                cached: true,
                etag: c.etag,
            });
        }
        let content_type = resp
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("application/octet-stream")
            .to_string();
        let etag = resp
            .headers()
            .get("etag")
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());
        let bytes = resp.bytes().await?;
        let (body, encoding) = if content_type.starts_with("text/")
            || content_type.contains("json")
            || content_type.contains("xml")
        {
            (
                String::from_utf8_lossy(&bytes).to_string(),
                "text".to_string(),
            )
        } else {
            (base64_engine_encode(&bytes), "base64".to_string())
        };
        let entry = Cached {
            body: body.clone(),
            encoding: encoding.clone(),
            content_type: content_type.clone(),
            etag: etag.clone(),
            expires: std::time::Instant::now() + ttl,
        };
        self.cache.lock().insert(url.to_string(), entry);
        Ok(ProxyContentResult {
            content_type,
            body,
            encoding,
            cached: false,
            etag,
        })
    }
}

fn base64_engine_encode(bytes: &[u8]) -> String {
    use base64::Engine;
    base64::engine::general_purpose::STANDARD.encode(bytes)
}
