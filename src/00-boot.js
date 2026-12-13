/**
 * 模块引导：本产物允许解析的模块表。
 *
 * 0.2 的 Web 外壳与 0.3 的 ui-react 提供方都通过模块表共享 React。
 * 客户端仅按模块 id 读取宿主实例，避免引入第二份 React。
 */
const react = require('react');
const { createPortal } = require('react-dom');

/** 简写：本产物全程用它构造元素。 */
const h = react.createElement;
