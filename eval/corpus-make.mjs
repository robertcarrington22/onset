import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
const onset = import.meta.dirname + "/..";
const require = createRequire(onset + "/package.json");
const load = (p) => import(pathToFileURL(require.resolve(p)).href);
const hf = await load("@huggingface/transformers"); const H = hf.env ? hf : hf.default;
H.env.cacheDir = onset + "/data/models";
const kk = await load("kokoro-js"); const KokoroTTS = kk.KokoroTTS ?? kk.default.KokoroTTS;
const orig = H.StyleTextToSpeech2Model.from_pretrained.bind(H.StyleTextToSpeech2Model);
H.StyleTextToSpeech2Model.from_pretrained = (id, o) => orig(id, { ...o, session_options: { intraOpNumThreads: 6, interOpNumThreads: 1 } });
const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "fp32", device: "cpu" });
const sr = 24000;
const wav = (x, f) => { const b = Buffer.alloc(44 + x.length * 2); b.write("RIFF",0); b.writeUInt32LE(36+x.length*2,4); b.write("WAVEfmt ",8); b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22); b.writeUInt32LE(sr,24); b.writeUInt32LE(sr*2,28); b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write("data",36); b.writeUInt32LE(x.length*2,40); x.forEach((v,i)=>b.writeInt16LE(Math.max(-1,Math.min(1,v))*32767|0,44+i*2)); fs.writeFileSync(f,b); };
const lines = [
 "I had a really long day at the office, and I just want to go home.",
 "Every morning I walk down to the corner and buy a cup of coffee.",
 "Only a few people showed up to the meeting this afternoon.",
 "Apples are on sale at the store near my apartment.",
 "Can I get a large coffee with oat milk, please?",
 "My brother called me last night about the trip to Denver.",
 "We should probably leave before the traffic gets any worse.",
 "Tell me what you think about the new schedule for next week.",
 "She bought a blue bicycle from a man who lives down the street.",
 "I'm not sure whether the train stops at that station on Sundays.",
 "After dinner we watched a movie and went to bed early.",
 "Do you know what time the pharmacy closes tonight?",
 "The bakery by the park makes the best bread in town.",
 "I told my boss that the report would be ready by Friday.",
 "It was raining so hard that we decided to stay inside.",
 "Under the table there was a small box full of old photographs.",
 "Nobody remembered to bring the keys, so we waited outside.",
 "Our neighbors are moving to Chicago at the end of the month.",
 "Hello, my name is Robert and I'm calling about the apartment.",
 "Would you mind sending me the address one more time?",
];
const voices = process.argv[3].split(",");
const dir = import.meta.dirname + "/corpus";
fs.mkdirSync(dir, { recursive: true });
let n = 0;
for (const v of voices) for (let i = 0; i < lines.length; i++) {
  const a = (await tts.generate(lines[i], { voice: v })).audio;
  wav(a, `${dir}/${v}-${String(i).padStart(2,"0")}.wav`); n++;
}
fs.writeFileSync(dir + "/lines.json", JSON.stringify(lines));
console.log("rendered", n);
