export function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = 0.96;
  const voice = synth
    .getVoices()
    .find((entry) => entry.lang.toLowerCase().replace("_", "-").startsWith("en-us"));
  if (voice) utterance.voice = voice;
  synth.speak(utterance);
}
