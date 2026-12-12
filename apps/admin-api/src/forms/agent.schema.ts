import { type Static, Type } from "@sinclair/typebox";

// Browser-importable: import only `@sinclair/typebox`, never elysia or server code.

/** A model of providers.toml, by provider id and model id. */
const ModelRef = Type.Object({
	provider: Type.String({ minLength: 1, maxLength: 64 }),
	model: Type.String({ minLength: 1, maxLength: 200 }),
});

/** The pick and its fallbacks in the order they are asked (left out = the saved ones stay, [] = none). */
export const AgentPick = Type.Object({
	...ModelRef.properties,
	fallbacks: Type.Optional(Type.Array(ModelRef, { maxItems: 5 })),
});

export type AgentPick = Static<typeof AgentPick>;
