import torchaudio as ta
from chatterbox.tts import ChatterboxTTS

model = ChatterboxTTS.from_pretrained(device="cuda")
text = "I never thought I'd see this place again... but here I am."
wav = model.generate(text, exaggeration=0.7, cfg_weight=0.3)
ta.save("narration.wav", wav, model.sr)
