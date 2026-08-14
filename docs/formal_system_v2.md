# Formal System V2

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

## Initial Prototype Scope

The first implementation uses one graph with:

- `Life` state
- `Attack` state
- Damage calculation from `Attack * Power - Armor`
- `Damage Effect` generator
- Manual interactive trigger
- `Life <= 0` built from value, constant, comparison, and truth-conditioned trigger nodes
- Damage resolution followed by a post-effect death trigger

Actor subgraphs, spatial targeting, AI simulation, and reusable templates are intentionally excluded from the first V2 prototype.
