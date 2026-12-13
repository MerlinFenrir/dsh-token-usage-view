/**
 * Host 入口：贡献用量与计费统计。
 *
 * 注册六个独立会话统计单元，包括三种自有用量维度、计费、轮次/请求明细和事件切点。
 * 通过既有会话读取模型提供给客户端。请求明细仅在完整读取中提供。
 *
 * 统计注册表与 LLM 注册表都**以注入方式**获得，而非声明为硬依赖：
 * Loader 会跳过没有 Host 入口的客户端 bundle，因此缺少任一服务的组合仍须能
 * 加载本条目，只是贡献得更少。
 *
 * 配置（全部可选）：
 *
 *   utcOffsetMinutes: 480
 *     东经 UTC 分钟数，用于把用量归入某一天。默认取本进程偏移，也就是用户所在时区，
 *     因为 Host 运行在用户机器上。显式可配是因为统计必须确定，而时区无法从会话日志恢复。
 *
 *   retentionDays: 1095
 *     精确数据保留天数（按日 × 路由）。默认 3 年。
 *
 *   sourceUnits: {}
 *     来源到单位的显式覆盖，优先级最高。
 *
 *   billingRules: []
 *     按路由的价格覆盖。
 *
 * @module dsh-token-usage-view
 */
import { createBillingStats } from './projections/billing.js';
import { createRouteNames } from './projections/names.js';
import { createUsageStats } from './projections/usage.js';
import { createTurnStats } from './projections/turns.js';
import { createCutStats } from './projections/requests.js';
import { startProjectionBackfill } from './projections/backfill.js';

/** 路由显示名的重新读取间隔。 */
const NAME_REFRESH_MS = 5 * 60 * 1000;

/**
 * Host 插件主体。
 * @param ctx - Host 上下文。
 * @param config - 行配置。
 */
export async function apply(ctx, config) {
  if (ctx === null || typeof ctx !== 'object' || typeof ctx.inject !== 'function') return;
  const names = createRouteNames();

  // 显示名是装饰性的：查询失败绝不能阻止统计注册，因此解析是「发出即忘」，
  // 缓存回退到原始 id。周期刷新让新增的 provider 或模型无需重启即可显示。
  ctx.inject(['llm'], (scoped) => {
    scoped.effect(() => {
      const refresh = () => {
        void Promise.resolve(names.resolve(scoped.llm)).catch(() => undefined);
      };
      refresh();
      const timer = setInterval(refresh, NAME_REFRESH_MS);
      return () => clearInterval(timer);
    }, 'dsh-token-usage-view: route names');
  });

  // 可选贡献者：服务出现时回调运行，每个注册都是该作用域上的 effect，
  // 因此卸载会移除全部键。
  const binding = ctx.inject(['sessionProjections'], async (scoped) => {
    const units = [...createUsageStats(config, names), createBillingStats(config), createTurnStats(config), createCutStats()];
    await Promise.all(units.map((definition) => scoped.sessionProjections.register(definition)));
    // 冷会话摘要只有持久缓存命中时才会随目录返回。在全部独立单位注册后，
    // 有存储与缓存服务的 Host 启动一次后台补齐，缺少服务时仍可正常加载。
    scoped.inject(['sessions', 'sessionPersistence', 'sessionProjectionCache'], startProjectionBackfill);
  });

  // 服务已存在时等待注册完成，让激活后的读取能立即看到统计。
  if (ctx.get('sessionProjections') !== undefined) await binding;
}
