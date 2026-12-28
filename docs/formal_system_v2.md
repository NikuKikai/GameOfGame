# Formal System V2

> 历史版本。当前实现、接线语义与验证步骤见 [Formal System V3](formal_system_v3.md)。

## Objective

The system is a visual formal language for dynamic game-like models. It should allow combat values, state transitions, timed processes, and trigger logic to coexist in one graph. Subgraphs are allowed as an organizational tool, but the base model must not require an explicit split between calculation graphs and process graphs.

## Core Grammar

The graph uses a small set of node roles and three edge kinds.

### Edge Kinds

| Kind | Meaning |
| --- | --- |
| `value` | Evaluation dependency. It reads state or an upstream computed value during the sampling phase. |
| `trigger` | Execution dependency. It allows a node to run, emit, or generate an instance. |
| `effect` | State mutation delivery. It applies a generated effect to a target state in arrival order. |

`value` edges are evaluated immediately during the earliest phase of a tick or trigger execution. They behave like calculation-graph edges.

`effect` edges do not decide when something happens. They only deliver an already generated effect.

`trigger` edges decide when an effect generator, trigger node, timer, action, or process node runs.

## Effect Generator

An effect generator is required between calculation results and state mutation.

```text
Damage Formula --value--> Damage Effect
Manual Source  --trigger--> Damage Effect
Damage Effect  --effect--> Life
```

This separates three concepts:

- A formula continuously defines a value.
- A trigger decides when that value is sampled.
- An effect generator turns the sampled value into a concrete mutation instance.
- The effect generator owns an application mode symbol: `+`, `=`, or `×`.

Without this node, a graph cannot distinguish "the damage value currently equals 120" from "120 damage has just occurred".

Damage sign is not stored on the effect generator. Negative damage is produced by the upstream calculation graph, then applied by a `+` effect generator.

## Conditions

Conditions must be built from graph structure, not expression text.

```text
Life --value--> <=
0    --value--> <=
<=   --value--> Death Trigger
Death Trigger --trigger--> Death Effect
Death Effect --effect(=)--> Alive
```

Comparison nodes, constants, and truth-conditioned trigger nodes replace handwritten expressions such as `Life <= 0`.

## Simulation Order

Each execution step follows deterministic phases:

1. Sample all reachable `value` dependencies.
2. Resolve `trigger` propagation.
3. Generate effect instances.
4. Apply `effect` instances to states in arrival order.
5. Commit state and log the result.

Ordering and conflict resolution are controlled by graph structure and edge arrival order. The tool does not try to infer whether an order is correct.

## Time Modes

Timed behavior follows Machinations-style source and node modes rather than new edge kinds.

Examples:

- Manual trigger
- Tick trigger
- Interval trigger
- Duration process
- Probability source
- Truth-conditioned trigger

The edge grammar remains unchanged: time only changes when trigger nodes fire.

## Trigger Nodes

Triggering is split into three node roles.

### Manual Trigger

A manual trigger is a compact interactive node. Double-clicking it or pressing the toolbar run button emits its trigger output. It has no mode parameter and should not encode sequencing policy.

### Truth-Conditioned Trigger

A truth-conditioned trigger receives a boolean value input. It stores its previous sampled value and emits only on a `false -> true` transition. The node itself is evaluated when upstream value calculation changes during a trigger/effect resolution step.

### Sequence Trigger

A sequence trigger receives one trigger input and emits multiple trigger outputs by an explicit schedule.

Examples:

```text
tick 0   -> out1, out2
tick 100 -> out3
```

This node is useful for custom timelines, multi-hit skills, delayed effects, and staged processes. Output order is part of the node's schedule, not an implicit property of edge layout.

For post-effect checks, prefer a truth-conditioned trigger without an incoming trigger edge:

```text
Life --value--> <=
<= --value--> Death Trigger
```

The simulator checks truth-conditioned triggers after effect application, so the graph does not need a separate trigger edge only to force evaluation order.

## Scope and Invocation

Reusable graphs need concrete objects to enter a template without duplicating that template for every object combination. V2 uses scope containers for this.

A scope is a visual container that receives one owner object. It is not a special state type.

```text
object --value--> Object Scope
```

Inside an object scope:

- `Ref` nodes read or write named state on the scope owner.
- actor-owned `Local` nodes store persistent process state under the scope owner.
- ordinary calculation nodes do not gain ownership; they only consume values.

Only nodes with persistent state need scope ownership. Temporary query results, spatial hits, filters, aggregates, and ordinary formula values do not need a scope unless they maintain local state across ticks or triggers.

### Owner Injection

The owner of a scope is injected by a `value` edge. The user does not type an owner name.

```text
Invoke --value(object A)--> Object Scope
Invoke --value(object B)--> Object Scope
```

The graph may contain any number of object scopes. Each scope receives an owner object from upstream graph structure. The owner object may represent any domain entity or constructed context object.

Scopes may overlap or nest. This is allowed because scope only defines the default owner for local state and references inside that container.

### Overlap and Nesting

Scope membership is spatial in the editor but must resolve to an explicit owner rule in the graph model.

If a `Ref` node is inside exactly one scope, that scope provides the node's default owner.

```text
Object Scope(A)
  Value Ref -> ref owner = A
```

If a `Ref` node is inside nested scopes, the innermost scope provides the default owner.

```text
Object Scope(A)
  Object Scope(B)
    Value Ref -> ref owner = B
```

The outer owner is still available through explicit value edges if needed, but it is not the default owner for an implicit `Ref`.

If a `Ref` node is inside overlapping scopes with no nesting order, implicit owner resolution is invalid. The editor should reject that placement unless the `Ref` receives an explicit owner input.

```text
Object Scope(A) overlaps Object Scope(B)
  Value Ref -> invalid unless owner input is explicit
```

`Local` nodes follow a different rule. They use the full scope context as their owner key.

```text
Object Scope(A)
  Local -> local owner = (A)

Object Scope(A)
  Object Scope(B)
    Local -> local owner = (A, B)

Object Scope(A) overlaps Object Scope(B)
  Local -> local owner = stable_tuple(A, B)
```

This makes nested and overlapping scopes meaningful for persistent process state. A `Local` inside `B` nested in `A` is not merely owned by `B`; it is owned by the `(A, B)` context.

The tuple order must be stable. Nested scopes use outer-to-inner order. Overlapping scopes must use a graph-defined stable order, such as explicit scope order stored in the graph model, not draw order or incidental geometry.

Nodes that do not need ownership, such as pure operators, constants, stateless filters, query nodes, and transient aggregate nodes, may sit inside or across scopes without selecting an owner. Their placement is visual only unless they contain persistent local state.

Effect targets are resolved by the target `Ref` node's owner, not by the effect generator's position. A generator outside a scope may still write to a `Ref` inside a scope through an `effect` edge.

### Execution Scope

An execution is created by an invocation event. It is also represented as an object and may be connected to a scope.

```text
Invoke --trigger--> Cast Start
Invoke --value(execution object)--> Execution Scope
```

Inside an execution scope:

- execution-owned `Local` nodes store state for this one invocation.
- examples include sampled registers, timers, delayed queues, or temporary process memory.

Execution scope is not a separate fundamental kind from object scope. It is a scope whose owner object is the execution object.

### Invocation Chain

A typical action pipeline is:

```text
Global State --value--> Concat
Main Actor   --value--> Concat
Concat       --value--> Iterator
Iterator     --trigger/value--> Player Input or AI
Player Input / AI --value--> Spatial Model
Spatial Model --value--> Object Scopes
Spatial Model --trigger--> Cast Start
```

The spatial model is a plugin-style node. It may implement domain-specific selection, relation, collision, range, or filtering logic internally. The graph only sees its object and trigger outputs.

### Scope Rules

- Scope ownership is structural: moving a `Local` or `Ref` node into a scope changes its default owner.
- A scope should receive exactly one owner object input for a given execution context.
- `Ref` nodes inside a non-overlapping scope context use the innermost scope owner unless explicitly connected to another object source.
- `Ref` nodes in an overlapping scope region are invalid unless explicitly connected to an owner object.
- `Local` nodes inside a scope store by `(node id, owner tuple)`.
- `Local` nodes outside any scope are invalid unless their node type is explicitly stateless.
- `value` and `effect` edges still define data and mutation flow; scope only defines ownership of persistent node state and default reference owner.

Owner also defines lifetime. When an owner object is destroyed, the states and local runtime entries owned by that object or by tuples containing that object become unreachable and should be released by the runtime. In an implementation with ordinary object references and garbage collection, this can fall out naturally if local storage is keyed through owner objects rather than detached string identifiers.

This keeps the graph reusable without hardcoded role keywords. Domain names are ordinary object values produced by upstream nodes.
