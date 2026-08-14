# Agent Note: Subagent 继承父级最近实际使用的路由

Status: implemented

[English](2026-08-14-subagent-inherits-latest-used-route.md) | 中文

## Problem

Agent 的 `options` 是其创建时默认值，而最新 `request/header` 记录该 Session 实际使用的提供方、模型和请求配置。进程内子 agent 创建只读取 `parent.options`，因此父级切换模型后启动的一次性或可继续子 agent 可能静默使用父级的旧路由。可继续创建还会独立解析描述符，因此只修改子 agent 工厂会让初始 Activation 使用一条路由，而冷恢复重建另一条路由。

把每个生效请求字段都复制到子 agent 的 `AgentOptions` 会造成第二个缺陷。标记为适配器默认值的 `maxTokens` 属于其确切提供方／模型路由；把它提升为显式子 agent 选项，会阻止子 agent 的适配器在路由变化后重新物化适当的默认值。[适配器自有 max-token 决策](../architecture/2026-07-30-adapter-owned-max-token-defaults.md)要求请求重建保留这项区分。

## Decision

`resolveChildAgentOptions()` 优先读取父级最新的 `request/header`，只有父级尚未发出请求时才回退到 `parent.options`。调用方提供的子 agent `agentOptions` 继续拥有最终优先级。显式的生效 `maxTokens` 会被继承；由 `adapterDefaults.maxTokens` 标记的值则保持省略，让子 agent 路由自行解析其默认值。

可继续创建会在第一次 await 前只解析一次完整的子 agent 选项。初始 Agent 接收这些选项，持久描述符也从同一值记录 provider／model。该描述符继续作为冷恢复路由；父级之后的切换不会改变已经建立的子 agent。

## Alternatives considered

**会话选择模型时修改 `parent.options`。** 拒绝，因为该对象是 Agent 的创建输入，其他消费方也按此语义读取它。使其可变会把 subagent 继承与 host 专有的选择代码耦合，并改变 subagent 包之外的系统提示词行为。

**逐字复制最新请求的完整配置。** 拒绝，因为适配器自有默认值会变成显式子 agent 选项。这会在之后切换路由时继续携带旧路由的输出预算，而不是解析新适配器的默认值。

**读取 Web host 的内存模型选择。** 拒绝，因为进程内 subagent 提供方与 host 无关，而尚未产生请求的 UI 选择还不是持久事实。Session request header 才是共享的可重建记录。

## Verification

一个真实的进程内一次性组合通过 `agent/request` 切换父级的 provider／model 和显式输出预算，然后观察子 agent 使用已记录的值。第二个用例给父级提供适配器自有输出默认值，并观察子 agent 重新物化该值，而不是将其固定在 `AgentOptions` 中。可继续覆盖则在初始执行、持久描述符和冷恢复中观察同一条已切换路由。

## Consequences

父级实际使用某条已选路由后启动的子 agent 会跟随该路由，除非调用方提供子 agent 专用选项。尚未产生父级请求的选择不会隐式覆盖创建默认值；要求这种请求前选择的调用方需要显式提供。

可继续子 agent 会在各个进程内 Activation 时段之间保留其自身创建时解析的路由。适配器自有默认值可以从当前部署配置重新物化，而显式父级或子 agent 输出上限在初始子 agent Activation 中仍保持显式。
