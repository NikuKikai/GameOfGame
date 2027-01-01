**English** · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

# Relatograph

*Modeling Game Mechanics as One Shared Relational Graph*

Relatograph is a visual editor and simulator for game mechanics. Conventional node graphs take pre-divided objects as given and organize attributes and logic separately for each object. This project adopts a **relational perspective**: the laws and relations shared by the world are the basic units, and an object is constituted by the way it participates in those laws.

- **Laws precede objects.** Changes in health, the duration of burning, and the resolution of a hit are expressed in one shared graph. A character is not an object outside the laws invoking them, but a way of participating in them.
- **Individuals are constituted by relations.** There is no `Character` class, and a character template is not an encapsulated object, but a set of choices distributed across node states, edge permissions, and parameter overrides. Its mechanics are determined by the paths it enables.
- **Attributes hold dictionaries.** Health does not belong to a character; the health node stores each instance's health keyed by ID. The same ID runs through dispersed records such as attack power and burn timers, constituting the instance's identity.
- **Positions are bound by events.** Attacker and target are not intrinsic identities, but relational positions within an interaction. A signal binds IDs to these positions and determines whose state is read or written; in self-damage, one ID occupies both positions.
- **Design is path selection.** A new character does not presuppose bespoke logic, but is constituted by the relations and paths enabled, and the parameter differences introduced, within existing laws. A combination of paths never before enabled together can form a new character.

The editor presents the laws of the world and the paths of an individual character in the same graph; the simulator shows, through signals, how a law holds in each interaction.

## Run locally

```sh
npm install
npm run dev
```

[V3 design notes (Chinese)](docs/formal_system_v3.md) · [MIT](LICENSE)
