import { assign, createActor, setup, fromPromise } from "xstate";
import { speechstate } from "speechstate";
import type { Settings } from "speechstate";

import type { DMEvents, DMContext, Message } from "./types";

import { KEY } from "./azure";

const azureCredentials = {
  endpoint:
    "https://northeurope.api.cognitive.microsoft.com/sts/v1.0/issuetoken",
  key: KEY,
};

const settings: Settings = {
  azureCredentials: azureCredentials,
  azureRegion: "northeurope",
  asrDefaultCompleteTimeout: 0,
  asrDefaultNoInputTimeout: 5000,
  locale: "en-US",
  ttsDefaultVoice: "en-US-DavisNeural",
};

const dmMachine = setup({
  types: {
    /** you might need to extend these */
    context: {} as DMContext,
    events: {} as DMEvents,
  },
  actions: {
    sst_prepare: ({ context }) => context.spstRef.send({ type: "PREPARE" }),
    sst_listen: ({ context }) => context.spstRef.send({ type: "LISTEN" }),
  },
  actors: {
    getModels: fromPromise<any, null>(()=>
      fetch("http://localhost:11434/api/tags").then((response) => response.json())
    ),
    getChatCompletion: fromPromise<any, Message[]>(({input}) => {
      const body = {
        model: "llama3.2",
        stream: false,
        temperature: 0.7,
        messages: input
      };
      return fetch("http://localhost:11434/api/chat", {
        method: "POST",
        body: JSON.stringify(body),
      }).then(response => response.json());
    }),
  },
}).createMachine({
  id: "DM",
  context: ({ spawn }) => ({
    spstRef: spawn(speechstate, { input: settings }),
    informationState: { latestMove: " " },
    lastResult: "",
    ollamaModels: [],
    messages: [
      {
        role: "system",
        content:
          "You are a conversational voice assistant. Keep your responses brief and casual between 1 to 2 sentences maximum",
      },
    ] as Message[],
  }),
  initial: "Prepare",
  states: {
    Prepare: {
      entry: "sst_prepare",
      on: {
        ASRTTS_READY: "GetModels",
      },
    },
    GetModels: {
      invoke: {
        src: "getModels",
        input: null,
        onDone: {
          target: "Greeting",
          actions: assign(({event}) => ({
            ollamaModels: event.output.models.map((x: any)=> x.name),
          })),
        },
        onError: {
          target: "Greeting",
        },
      },
    },
    // for llm to start convo by generating a greeting 
    Greeting: {
      invoke: {
        src: "getChatCompletion",
        input: ({ context }) => [
          ...context.messages,
          {
            role: "user",
            content: "Generate a short and friendly greeting to start the conversation.",
          },
        ],
        onDone: {
          target: "Loop",
          actions: assign({
            messages: ({ context, event }) => {
              const content = event.output?.message?.content 
                ?? "Hi, I am your personal assistant! How may I help you today?";
              return [
                ...context.messages,
                {
                  role: "assistant",
                  content,
                },
              ];
            },
          }),
        },
        onError: {
          target: "Loop",
          actions: assign({
            messages: ({ context }) => [
              ...context.messages,
              {
                role: "assistant",
                content: "Hi, I am your personal assistant! How may I help you today?",
              },
            ],
          }),
        },
      },
    },
    Loop: {
      initial: "Speaking",
      states: {
        Speaking: {
          entry: ({ context }) =>
            context.spstRef.send({
              type: "SPEAK",
              value: {
                utterance:
                  context.messages[context.messages.length - 1].content,
              },
            }),
          on: {
            SPEAK_COMPLETE: "Ask",
          },
        },

        Ask: {
          entry: "sst_listen",
          on: {
            RECOGNISED: {
              target: "ChatCompletion",
              actions: assign({
                messages: ({ context, event }) => [
                  ...context.messages,
                  {
                    role: "user",
                    content: event.value[0].utterance,
                  },
                ],
              }),
            },

            ASR_NOINPUT: {
              target: "ChatCompletion",
              actions: assign({
                messages: ({ context }) => [
                  ...context.messages,
                  {
                    role: "user",
                    content:
                      "The user did not respond. Ask again or check if they are still there.",
                  },
                ],
              }),
            },
          },
        },

        //LLm generating assistant message after each dialogue exchange
        ChatCompletion: {
          invoke: {
            src: "getChatCompletion",
            input: ({ context }) => context.messages,
            onDone: {
              target: "Speaking",
              actions: assign({
                messages: ({ context, event }) => {
                  const content = event.output?.message?.content 
                    ?? "(I could not understand the statement. Could you try again?)";
                  return [
                    ...context.messages,
                    {
                      role: "assistant",
                      content,
                    },
                  ];
                },
              }),
            },
            onError: {
              target: "Speaking",
              actions: assign({ 
                messages: ({ context }) => [
                  ...context.messages,
                  {
                    role: "assistant",
                    content: "Seems like something went wrong! Could you try again?",
                  },
                ],
              }),
          },
          },
        },
      },
    },
  },
});

const dmActor = createActor(dmMachine, {}).start();

dmActor.subscribe((state) => {
  console.group("State update");
  console.log("State value:", state.value);
  console.log("State context:", state.context);
  console.groupEnd();
});

export function setupButton(element: HTMLButtonElement) {
  element.addEventListener("click", () => {
    dmActor.send({ type: "CLICK" });
  });
  dmActor.subscribe((snapshot) => {
    const meta: { view?: string } = Object.values(
      snapshot.context.spstRef.getSnapshot().getMeta()
    )[0] || {
      view: undefined,
    };
    element.innerHTML = `${meta.view}`;
  });
}