# Agent Note: Subagents inherit the parent's latest used route

Status: implemented

English | [中文](2026-08-14-subagent-inherits-latest-used-route.zh.md)

## Problem

An Agent's `options` are its creation-time defaults, while the latest `request/header` records the provider, model, and request configuration that the Session actually used. In-process child creation read only `parent.options`, so a one-shot or continuable child started after a parent model switch could silently use the parent's old route. Continuable creation also resolved its descriptor independently, so changing only the child factory could let the initial Activation use one route and a cold resume reconstruct another.

Copying every effective request field into child `AgentOptions` creates a second defect. A `maxTokens` value marked as an adapter default belongs to its exact provider/model route; promoting it to an explicit child option prevents the child's adapter from rematerializing the appropriate default after routing. The [adapter-owned max-token decision](../architecture/2026-07-30-adapter-owned-max-token-defaults.md) requires that distinction to survive request reconstruction.

## Decision

`resolveChildAgentOptions()` reads the parent's latest `request/header` first and falls back to `parent.options` only before the parent has issued a request. Caller-supplied child `agentOptions` retain final precedence. An explicit effective `maxTokens` is inherited, while a value marked by `adapterDefaults.maxTokens` is omitted so the child route resolves its own default.

Continuable creation resolves the complete child options once before its first await. The initial Agent receives those options, and the durable descriptor records the provider/model from the same value. That descriptor remains the cold-resume route; a later parent switch does not mutate an already established child.

## Alternatives considered

**Mutate `parent.options` when a session selects a model.** Rejected because the object is the Agent's creation input and other consumers read it as such. Making it mutable would couple subagent inheritance to host-specific selection code and alter system-prompt behavior outside the subagent package.

**Copy the complete latest request config verbatim.** Rejected because adapter-owned defaults would become explicit child options. That would carry a previous route's output budget across a later route change instead of resolving the new adapter's default.

**Read the Web host's in-memory model selection.** Rejected because in-process subagent providers are host-independent, and a UI selection that has not produced a request is not yet a durable fact. The Session request header is the shared reconstructable record.

## Verification

A real in-process one-shot composition switches the parent's provider/model and explicit output budget through `agent/request`, then observes the child use the logged values. A second case gives the parent an adapter-owned output default and observes the child rematerialize it rather than pin it in `AgentOptions`. Continuable coverage observes the same switched route in initial execution, the durable descriptor, and cold resume.

## Consequences

A child started after its parent actually uses a selected route follows that route unless the caller supplies child-specific options. A selection that has not produced a parent request does not override creation defaults implicitly; callers that require such a pre-request choice provide it explicitly.

Continuable children keep the route resolved at their own creation across process-local Activation epochs. Adapter-owned defaults may be rematerialized from current deployment configuration, while explicit parent or child output caps remain explicit for the initial child Activation.
