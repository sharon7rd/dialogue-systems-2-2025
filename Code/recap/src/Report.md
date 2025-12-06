# **Lab 2: LLMs for dialogue systems**

## Part 2: Exploration (option 1: further experiments with chit-chat LLM)
State Flow:

*Prepare → GetModels → Greeting → Loop (Speaking → Ask → ChatCompletion → Speaking)*

- This dialogue flow structure allows the system to: start by first initialising the speech services, and then fetch the available models (in this case Ollama). After this is Greeting in which the LLM generates an initial greeting. This is followed by an infinite conversation cycle Loop with three substates. 

Temperature Variations and Response Observations: 
- Temperature 0.2 responses were significantly shorter and simpler than 0.7. despite being less creative it is ideal for consise and focused responses (focus on only answering the specific question)
- Temperature 0.7 had a more natural tone but longer with more elaboration (which was sometimes beyond what the question asked). Better for more engaging/deeper conversation.


Greeting problem
- the system generates various greetings, here are some of the common observed greetings: "Hi! How are you?", "Hello there! Is there anything I can help you with?", "Hey there! How's your day going so far?". 
- This approach reveals a weakness with the Greeting phase. It presupposes the conversation direction i.e, greetings like "how's your day going so far?" pushes the conversation towards a certain direction. Hence, the system assume's the user's intent, but not all users would want to dicuss their day (eg: many might have specific tasks in mind). This reduces user's agency. 
- Potential improvements: to allow the option for user's to initiate the conversation. To have a standard response with minor variations such as: "Hi! I'm your personal assistant! What can I help you with?", "Hi! Hope you are doing well! How may I help you?", "Hello! How can I assist you today" etc



Technical challenge: *microphone configuration*
- During testing, speechstate.js consistently failed to recognise any utterances (with all user speech resulting in ASR_NOINPUT events) despite the user clearly speaking.
- I had initially assumed the problem to be an authentication issue with Azure Speech Service credentials. However, the root cause of the issue was later revealed to be related to mircrophone device selection. Even though the browser microphone permission was granted, the browser was not accessing the system's default microphone (rather connected to an alternative/secondary audio input device). Thus, the device wasn't capturing any of the audio properly. 
