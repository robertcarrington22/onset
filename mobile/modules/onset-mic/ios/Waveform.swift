import AVFoundation
import QuartzCore
import os

// The live picture of a voice, for the line in Practice. It listens beside the
// recorder and never touches the file the analyzer measures, so if it can't start
// the turn is recorded exactly as before.
//
// For every 16 ms of sound it keeps the highest and lowest point the waveform
// reached, in the order it reached them. That is the real oscillation, thinned
// out, not a loudness average. It saves nothing.
//
// The line must never sit flat while someone is speaking. So this watches itself:
//   - If the live feed gives nothing for half a second it is rebuilt, a few times.
//   - While the feed is down, the line follows the recorder's own loudness reading
//     instead. That is an outline of the voice and not its oscillation, but it
//     moves when the person speaks, and it uses the microphone the turn is
//     recorded from, so it works whenever recording does.
//   - What happened is kept in `source` and `trouble`, for the Lab page.
final class Waveform {
  static let shared = Waveform()
  static let bucket = 0.016 // seconds. The same number as BUCKET in src/voice-line.ts
  private static let dead: Float = 0.000001 // below this the feed is sending zeros, not a quiet room
  private static let audible: Float = 0.002 // the recorder is hearing something
  private static let most = 6 // rebuilds in one run, a second apart

  // How loud the recorder hears the mic right now, 0 to 1. Set by the module.
  var level: (() -> Float)?

  // "wave" is the live feed, "meter" the recorder's loudness, "none" neither.
  private(set) var source = "none"
  private(set) var trouble = ""
  private(set) var tries = 0

  private var engine: AVAudioEngine?
  private let store = PeakStore()
  private var sink: AVAudioSinkNode?
  private var moved: NSObjectProtocol?
  private(set) var on = false
  private var began: CFTimeInterval = 0 // when this run started
  private var heard: CFTimeInterval = 0 // when the live feed last carried sound
  private var tried: CFTimeInterval = 0 // when the feed was last built
  private var metered: CFTimeInterval = 0 // how far the loudness reading has been drawn

  // On the main thread, after the recorder has set up the audio session.
  func start() {
    guard !on else { return }
    on = true
    began = CACurrentMediaTime()
    heard = 0
    metered = began
    tries = 0
    source = "none"
    trouble = ""
    listen()
  }

  func stop() {
    guard on else { return }
    on = false
    unhook()
    store.empty()
  }

  // Everything heard since the last call, two signed points to a bucket. Called
  // by the line on the main thread, once for each frame it draws.
  func take(into out: inout [Float]) {
    store.take(into: &out)
    guard on else { return }
    let now = CACurrentMediaTime()
    if out.contains(where: { abs($0) > Waveform.dead }) {
      heard = now
      metered = now
      source = "wave"
      return
    }
    // Nothing came, or only zeros. A moment of that is normal while the feed starts.
    guard now - max(heard, began) > 0.5 else { return }
    let loud = level?() ?? 0
    let silentFeed = !out.isEmpty // the feed runs but carries no sound
    if silentFeed && loud < Waveform.audible {
      // The recorder hears nothing either. The line is right to be flat.
      return
    }
    if now - tried > 1, tries < Waveform.most {
      tries += 1
      if trouble.isEmpty { trouble = silentFeed ? "The live feed carried no sound." : "The live feed sent nothing." }
      unhook()
      listen()
    }
    guard level != nil else { return }
    // Draw the recorder's loudness for the time that has passed.
    out.removeAll(keepingCapacity: true)
    if now - metered > 0.25 { metered = now - Waveform.bucket }
    while metered + Waveform.bucket <= now {
      out.append(loud)
      out.append(-loud)
      metered += Waveform.bucket
    }
    if loud >= Waveform.audible { source = "meter" }
  }

  private func unhook() {
    if let moved { NotificationCenter.default.removeObserver(moved) }
    moved = nil
    engine?.stop()
    if let sink { engine?.detach(sink) }
    sink = nil
    engine = nil
  }

  // Builds the live feed from nothing each time. An engine kept from an earlier
  // run can hold on to the microphone as it was then, and never hear the new one.
  private func listen() {
    tried = CACurrentMediaTime()
    let session = AVAudioSession.sharedInstance()
    guard session.category == .playAndRecord, session.isInputAvailable else {
      trouble = "The audio session had no microphone."
      return
    }
    let engine = AVAudioEngine()
    let input = engine.inputNode
    // A sink can't convert, so it takes the input's own output format, and that
    // has to be at the hardware's rate. A route that is still settling reports no
    // rate, and connecting to it would crash.
    let format = input.outputFormat(forBus: 0)
    let hardware = input.inputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0,
      format.commonFormat == .pcmFormatFloat32,
      format.sampleRate == hardware.sampleRate
    else {
      trouble = "The microphone wasn't ready (\(Int(format.sampleRate)) Hz against \(Int(hardware.sampleRate)) Hz, \(format.channelCount) channels)."
      return
    }
    let store = self.store
    store.begin(rate: format.sampleRate, bucket: Waveform.bucket)
    // A sink hands over sound as the hardware delivers it, every 5 to 25 ms. A tap
    // would hold it back for about 100.
    let node = AVAudioSinkNode { _, frames, list -> OSStatus in
      // Channel one. If the channels are woven together, it is every nth sample.
      let first = list.pointee.mBuffers
      if let data = first.mData {
        let stride = max(1, Int(first.mNumberChannels))
        store.add(
          data.assumingMemoryBound(to: Float.self),
          frames: min(Int(frames), Int(first.mDataByteSize) / 4 / stride),
          stride: stride)
      }
      return noErr
    }
    engine.attach(node)
    engine.connect(input, to: node, format: format)
    engine.prepare()
    do {
      try engine.start()
    } catch {
      engine.detach(node)
      trouble = "The live feed didn't start: \(error.localizedDescription)"
      return
    }
    self.engine = engine
    sink = node
    // Headphones in or out, or a new recorder, stops the engine. It is built again
    // on the microphone as it is now.
    moved = NotificationCenter.default.addObserver(
      forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main
    ) { [weak self] _ in
      guard let self, self.on else { return }
      self.unhook()
      self.listen()
    }
  }
}

// Filled by the audio thread, emptied by the main one. The audio thread can't
// allocate or wait, so the space is set aside up front and the lock is held only
// long enough to copy a few numbers.
private final class PeakStore: @unchecked Sendable {
  private static let room = 512
  private let points = UnsafeMutablePointer<Float>.allocate(capacity: PeakStore.room)
  private let lock = UnsafeMutablePointer<os_unfair_lock>.allocate(capacity: 1)
  private var count = 0

  // Touched only by the audio thread while it runs.
  private var length = 768
  private var keep: Float = 0.99
  private var seen = 0
  private var lastIn: Float = 0
  private var lastOut: Float = 0
  private var low: Float = 0
  private var high: Float = 0
  private var lowAt = 0
  private var highAt = 0

  init() {
    points.initialize(repeating: 0, count: PeakStore.room)
    lock.initialize(to: os_unfair_lock())
  }

  deinit {
    points.deallocate()
    lock.deallocate()
  }

  func begin(rate: Double, bucket: Double) {
    length = max(1, Int((rate * bucket).rounded()))
    // Takes out the slow drift and handling rumble under 60 Hz, below any voice.
    keep = Float(exp(-2 * Double.pi * 60 / rate))
    seen = 0
    lastIn = 0
    lastOut = 0
  }

  func add(_ samples: UnsafePointer<Float>, frames: Int, stride: Int) {
    for i in 0..<frames {
      let x = samples[i * stride]
      let y = keep * (lastOut + x - lastIn)
      lastIn = x
      lastOut = y
      if seen == 0 || y < low {
        low = y
        lowAt = seen
      }
      if seen == 0 || y > high {
        high = y
        highAt = seen
      }
      seen += 1
      if seen >= length {
        seen = 0
        os_unfair_lock_lock(lock)
        if count + 2 <= PeakStore.room {
          points[count] = lowAt < highAt ? low : high
          points[count + 1] = lowAt < highAt ? high : low
          count += 2
        }
        os_unfair_lock_unlock(lock)
      }
    }
  }

  func take(into out: inout [Float]) {
    out.removeAll(keepingCapacity: true)
    out.reserveCapacity(PeakStore.room) // before the lock, so the audio thread never waits on it
    os_unfair_lock_lock(lock)
    for i in 0..<count { out.append(points[i]) }
    count = 0
    os_unfair_lock_unlock(lock)
  }

  func empty() {
    os_unfair_lock_lock(lock)
    count = 0
    os_unfair_lock_unlock(lock)
  }
}
