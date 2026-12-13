/**
 * 模块引导：本产物允许解析的模块表。
 *
 * 这些请求是 shell 冻结模块表里的平台种子词（React 与静态 UI 库），
 * 因此本包不声明 `dsh.client.external`——声明它需要一条 boot-graph 记录，
 * 而种子模块由基线表本身应答。
 */
const react = require('react');
const { createPortal } = require('react-dom');

/** 简写：本产物全程用它构造元素。 */
const h = react.createElement;
