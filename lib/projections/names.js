/**
 * 来源与模型的显示名缓存。
 *
 * 一条持久事件只携带 `provider/model`，而 `provider` 是**路由键**，不是厂商：
 * 同一批模型可能经不同网关到达（`wb-cn:*`、`trae-cn:*`、`opencodego:*`）。
 * 因此数据模型里没有厂商，从模型 id 猜厂商只是启发式，读起来却像事实。
 *
 * 所以一条路由用数据真正支持的两种名字来标注，两者都来自模型设置页所渲染的
 * 同一个注册表：
 *
 *   providerName  `ctx.llm.listProviders()` → `{ id, name }`
 *   modelName     `ctx.llm.listModels(provider)` → `{ id, name }`
 *
 * 标签渲染为 `providerName · modelName`。
 *
 * 注册表查询是异步的，而统计的 `view()` 是同步的，因此名字在加载时解析进缓存，
 * 之后同步读取。路由已卸载或查询失败时回退到原始 id，而不是抛错——历史比适配器活得久。
 *
 * @module dsh-token-usage-view/projections/names
 */

/**
 * 路由的字符串键。
 * @param provider - provider 键。
 * @param model - 模型 id。
 * @returns `provider/model`。
 */
export function routeKey(provider, model) {
  return `${provider}/${model}`;
}

/**
 * 创建显示名缓存。
 * @returns 缓存对象，带供统计视图同步读取的接口。
 */
export function createRouteNames() {
  /** providerId → 显示名 */
  const providers = new Map();
  /** `provider/model` → 显示名 */
  const models = new Map();
  let resolvedAt = 0;

  return {
    /**
     * 重新读取当前 LLM 注册表。绝不抛错：某个 provider 列不出模型时，
     * 它保留自己的显示名，模型则回退到原始 id。
     * @param llm - `llm` 服务。
     * @returns 读到名字的 provider 数量。
     */
    async resolve(llm) {
      if (llm === null || typeof llm !== 'object' || typeof llm.listProviders !== 'function') return 0;
      let list;
      try {
        list = llm.listProviders();
      } catch {
        return 0;
      }
      if (!Array.isArray(list)) return 0;
      providers.clear();
      models.clear();
      for (const provider of list) {
        if (provider === null || typeof provider !== 'object') continue;
        if (typeof provider.id !== 'string' || typeof provider.name !== 'string') continue;
        providers.set(provider.id, provider.name);
        try {
          const entries = await llm.listModels(provider.id);
          if (!Array.isArray(entries)) continue;
          for (const entry of entries) {
            if (entry === null || typeof entry !== 'object') continue;
            if (typeof entry.id !== 'string') continue;
            const name = typeof entry.name === 'string' && entry.name !== '' ? entry.name : entry.id;
            models.set(routeKey(provider.id, entry.id), name);
          }
        } catch {
          /* 保留 provider 名，模型回退到原始 id */
        }
      }
      resolvedAt = Date.now();
      return providers.size;
    },
    /** @returns provider（网关）的显示名，或原始 id。 */
    providerName(provider) {
      return providers.get(provider) ?? provider;
    },
    /** @returns 模型的显示名，或原始 id。 */
    modelName(provider, model) {
      return models.get(routeKey(provider, model)) ?? model;
    },
    /** @returns 上次读取注册表的时间，供诊断。 */
    resolvedAt() {
      return resolvedAt;
    },
  };
}
