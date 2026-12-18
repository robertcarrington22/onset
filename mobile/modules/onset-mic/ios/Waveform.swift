import AVFoundation
import os

// The live picture of a voice, for the line in Practice. It listens beside the
// recorder and never touches the file the analyzer measures, so if it can't start
// the turn is recorded exactly as before, only without the line.
//
// For every 16 ms of sound it keeps the highest and lowest point the waveform
// reached, in the order it reached them. That is the real oscillation, thinned
// out, not a loudness average. It saves nothing.
final class Waveform {
  static let shared = Waveform()
  static let bucket = 0.016 // seconds. The same number as BUCKET in src/voice-line.ts

  private let engine = AVAudioEngine()
  private let store = PeakStore()
  private var sink: AVAudioSinkNode?
  private var moved: NSObjectProtocol?
  private(set) var on = false
  private var tries = 0

  // On the main thread, after the recorder has set up the audio session.
  func start() {
    guard !on else { return }
    on = true
    tries = 0
    listen()
    // Headphones in or out stops the engine, so it picks up again on the new mic.
    moved = NotificationCenter.default.addObserver(
      forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main
    ) { [weak self] _ in
      guard let self, self.on else { return }
      self.unhook()
      self.tries = 0
      self.listen()
    }
  }

  // The microphone can take a moment to settle after the recorder opens it. Asking
  // once and giving up left the line flat for the whole run, so it asks again for
  // about five seconds.
  private func again() {
    guard on, sink == nil, tries < 25 else { return }
    tries += 1
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self] in
      guard let self, self.on, self.sink == nil else { return }
      self.listen()
    }
  }

  func stop() {
    guard on else { return }
    on = false
    if let moved { NotificationCenter.default.removeObserver(moved) }
    moved = nil
    unhook()
    store.empty()
  }

  // Everything heard since the last call, two signed points to a bucket.
  func take(into out: inout [Float]) {
    store.take(into: &out)
  }

  private func unhook() {
    engine.stop()
    if let sink { engine.detach(sink) }
    sink = nil
  }

  private func listen() {
    let format = engine.inputNode.inputFormat(forBus: 0)
    // A route that is still settling reports no rate, and connecting to it would crash.
    guard format.sampleRate > 0, format.channelCount > 0,
      format.commonFormat == .pcmFormatFloat32
    else { return again() }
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
    engine.connect(engine.inputNode, to: node, format: format)
    sink = node
    engine.prepare()
    do {
      try engine.start()
    } catch {
      unhook()
      again()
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
