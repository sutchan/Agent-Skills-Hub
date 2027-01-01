// server.js
// 本地静态站与投票/收藏 API 的入口。
// 本文件只负责装配（中间件顺序 + 路由挂载），具体实现按职责拆分至 server/ 下各模块，
// 以符合「单文件 ≤200 行」规范。挂载顺序即中间件优先级，调整前请先确认影响面。
import express from 'express';
import { HOST, PORT } from './server/config.js';
import { mountApi } from './server/api.js';
import { mountFileApi, uploadRoute } from './server/file-api.js';
import { mountHome, mountSpaFallback, mountStatic } from './server/pages.js';
import { requestLogger, logEvent, errorFields } from './server/log.js';
import { rateLimitMiddleware } from './server/ratelimit.js';
import { mountSecurityHeaders } from './server/security-headers.js';

const app = express();

// 不信任客户端可伪造的 X-Forwarded-For：默认关闭 trust proxy，
// 限流改用 server/client-ip.js 只解析平台注入且客户端不可覆盖的可信 IP 头（或直连 socket）。
app.set('trust proxy', false);

// 安全响应头（CSP / frame-ancestors / Permissions-Policy 等），须早于静态与路由挂载
mountSecurityHeaders(app);

// 结构化请求日志：注入 requestId / X-Request-Id，仅记录 API 与错误响应（见 server/log.js）
app.use(requestLogger());

// 文件上传走原始二进制：必须在 express.json() 之前按路径挂载，否则 body 会被 JSON 中间件消费。
// 该路由早于全局限流挂载，须在此单独套用限流，防止未认证上传耗尽磁盘/Blob 容量。
app.post('/api/upload', rateLimitMiddleware, uploadRoute);

// 限制 JSON 请求体大小，避免超大 payload 占用内存（投票/收藏接口只需 name/action）
app.use(express.json({ limit: "10kb" }));

// 静态与公开数据：挂在限流之前，不占用 API 配额
mountStatic(app);

// 限流：仅作用于其后挂载的 API 与页面路由
app.use(rateLimitMiddleware);

mountApi(app);
mountFileApi(app);
mountHome(app);

// JSON 404：未知的 /api/* 返回结构化错误，而非 express 默认 HTML（代码审查 #8）
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found', path: req.path });
});

// 全局错误兜底（避免未捕获异常泄露堆栈）
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  // 请求体解析失败属客户端错误：返回 400 并给出可读提示，
  // 不能与内部异常混为一谈（否则外部只需发一个畸形 body 就能制造 500 噪声）。
  if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload too large' });
  }
  logEvent('error', 'http.unhandled', { requestId: req.requestId, ...errorFields(err) });
  res.status(500).json({ error: 'Internal server error' });
});

// SPA 回退必须最后挂载：否则未知 /api 路径会被回退成 HTML，丢失上面的 JSON 404
mountSpaFallback(app);

app.listen(PORT, HOST, () => {
  logEvent('info', 'server.start', { host: HOST, port: PORT, url: `http://${HOST}:${PORT}` });
});
