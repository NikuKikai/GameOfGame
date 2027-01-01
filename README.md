**English** · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

# Game of Game

Game of Game is a visual editor and simulator for game mechanics. It uses a **relational model**.

- **One global graph.** All entities share the same computation graph. It defines the rules of the world and holds the runtime state of every instance.
- **Each instance is a subgraph.** Its template selects the paths it can use, the effects it can receive, and the parameters it supplies. These subgraphs can overlap, sharing nodes and connections.
- **Each attribute owns a dictionary keyed by character ID.** The health node stores every character’s health in one dictionary. A character’s ID is the key, and its current HP is the value.
- **An ID ties states together.** The same ID links a character’s records across health, attack power, and burn timers. Two instances can share the same subgraph and have independent histories.
- **An event binds roles.** Attacker and target are roles in a particular interaction. A signal carries the IDs that determine whose attack power to read and whose health to change. Self-damage binds both roles to the same ID.

Designing a character means choosing a subgraph of the world’s rules. A new character can emerge from a combination of existing paths that no other template uses.

## Run locally

```sh
npm install
npm run dev
```

[V3 design notes (Chinese)](docs/formal_system_v3.md) · [MIT](LICENSE)
