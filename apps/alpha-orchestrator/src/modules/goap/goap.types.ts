import { SENSOR_FACTS } from "@repo/core";

/** Fact: the channel persona's fixed answer language (ISO code), when it has one. */
export const PERSONA_LANG_FACT = "persona:lang";
/** Fact: the visitor picked `page:lang` in the widget's language picker (not guessed from the page). */
export const LANG_CHOSEN_FACT = "ui:langChosen";
/** Turn fact: the assistant message the visitor answers (a picked option, else the thread's last reply). Not a session fact: gone with the run. */
export const REPLY_TO_FACT = "replyTo";
/** Longest `replyTo` taken (the body limit of the message routes). */
export const REPLY_TO_MAX = 2000;
/** Fact: the visitor's message is in the history already (stored when the run began). */
export const USER_STORED_FACT = "userStored";

/** Facts the run is given and no action may write: core's plus the channel's and the widget's. */
export const APP_SENSOR_FACTS = [
	...SENSOR_FACTS,
	PERSONA_LANG_FACT,
	LANG_CHOSEN_FACT,
	REPLY_TO_FACT,
];
