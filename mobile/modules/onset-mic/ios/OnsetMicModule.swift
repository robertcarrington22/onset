import AVFoundation
import ExpoModulesCore

// Records and plays through one audio session, one job at a time.
//
// Measurement mode turns off the voice processing iOS would otherwise add, since
// echo cancellation and gain control rewrite the signal the analyzer measures.
// It also lowers output volume, so playback switches to its own category.
//
// Nothing here listens for silence. A recording ends when JS calls stop().
public class OnsetMicModule: Module {
  private var recorder: AVAudioRecorder?
  private var recordingURL: URL?
  private var player: AVAudioPlayer?
  private var finished: FinishedPlaying?
  private var playing: Promise?

  public func definition() -> ModuleDefinition {
    Name("OnsetMic")

    // The voice line falls back on this when its own feed gives nothing.
    OnCreate {
      Waveform.shared.level = { [weak self] in
        guard let recorder = self?.recorder, recorder.isRecording else { return 0 }
        recorder.updateMeters()
        return Float(pow(10.0, Double(recorder.peakPower(forChannel: 0)) / 20))
      }
    }

    AsyncFunction("permission") { () -> String in
      switch AVAudioSession.sharedInstance().recordPermission {
      case .granted: return "granted"
      case .denied: return "denied"
      default: return "undetermined"
      }
    }

    AsyncFunction("requestPermission") { (promise: Promise) in
      AVAudioSession.sharedInstance().requestRecordPermission { granted in
        promise.resolve(granted)
      }
    }

    AsyncFunction("start") { () throws -> String in
      self.stopPlayback()
      self.dropRecording()
      let session = AVAudioSession.sharedInstance()
      // 4 is allowBluetooth, which iOS 26 renamed. It keeps headsets working.
      let options: AVAudioSession.CategoryOptions = [
        .defaultToSpeaker, AVAudioSession.CategoryOptions(rawValue: 4),
      ]
      try session.setCategory(.playAndRecord, mode: .measurement, options: options)
      try session.setActive(true)

      let (next, url) = try self.record()
      self.recorder = next
      self.recordingURL = url
      return url.absoluteString
    }.runOnQueue(.main)

    // The line in Practice listens only while something is being recorded.
    AsyncFunction("showLine") { () in
      if self.recorder != nil { Waveform.shared.start() }
    }.runOnQueue(.main)

    // What the voice line followed on its last run, and why if it wasn't the live
    // feed. For the Lab page.
    AsyncFunction("lineStatus") { () -> [String: Any] in
      [
        "source": Waveform.shared.source,
        "tries": Waveform.shared.tries,
        "trouble": Waveform.shared.trouble,
      ]
    }.runOnQueue(.main)

    // Ends one line's file and starts the next without the microphone ever closing,
    // so someone can carry straight on into the next line.
    AsyncFunction("next") { () throws -> String? in
      let ended = self.recordingURL?.absoluteString
      let before = self.recorder
      let (recorder, url) = try self.record()
      before?.stop()
      self.recorder = recorder
      self.recordingURL = url
      return ended
    }.runOnQueue(.main)

    AsyncFunction("stop") { () -> String? in
      guard let current = self.recorder, let url = self.recordingURL else { return nil }
      Waveform.shared.stop()
      current.stop()
      self.recorder = nil
      self.recordingURL = nil
      return url.absoluteString
    }.runOnQueue(.main)

    AsyncFunction("cancel") { () in
      self.dropRecording()
    }.runOnQueue(.main)

    // Resolves true when the file played to its end and false when it was cut off.
    AsyncFunction("play") { (uri: String, promise: Promise) in
      self.stopPlayback()
      guard let url = URL(string: uri) else {
        promise.reject("PlayFailed", "That audio file couldn't be read.")
        return
      }
      do {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .default)
        try session.setActive(true)
        let next = try AVAudioPlayer(contentsOf: url)
        let delegate = FinishedPlaying { [weak self] in
          self?.finishPlayback(true)
        }
        next.delegate = delegate
        self.player = next
        self.finished = delegate
        self.playing = promise
        if !next.play() {
          self.finishPlayback(false)
        }
      } catch {
        promise.reject("PlayFailed", error.localizedDescription)
      }
    }.runOnQueue(.main)

    AsyncFunction("stopPlaying") { () in
      self.stopPlayback()
    }.runOnQueue(.main)

    View(VoiceLineView.self) {
      Prop("usual") { (view: VoiceLineView, usual: Double) in
        view.usual = usual
      }
      Prop("color") { (view: VoiceLineView, color: UIColor) in
        view.color = color
      }
      AsyncFunction("measured") { (view: VoiceLineView) -> Double in
        view.measured
      }
    }

    OnDestroy {
      Waveform.shared.stop()
      self.recorder?.stop()
      self.player?.stop()
    }
  }

  private func record() throws -> (AVAudioRecorder, URL) {
    let url = FileManager.default.temporaryDirectory
      .appendingPathComponent("onset-\(UUID().uuidString).wav")
    let settings: [String: Any] = [
      AVFormatIDKey: Int(kAudioFormatLinearPCM),
      AVSampleRateKey: 16000,
      AVNumberOfChannelsKey: 1,
      AVLinearPCMBitDepthKey: 16,
      AVLinearPCMIsFloatKey: false,
      AVLinearPCMIsBigEndianKey: false,
    ]
    let next = try AVAudioRecorder(url: url, settings: settings)
    next.isMeteringEnabled = true // costs nothing in the file; the voice line may read it
    guard next.record() else {
      throw Exception(name: "RecordFailed", description: "The microphone didn't start.")
    }
    return (next, url)
  }

  private func dropRecording() {
    Waveform.shared.stop()
    recorder?.stop()
    recorder?.deleteRecording()
    recorder = nil
    recordingURL = nil
  }

  private func stopPlayback() {
    player?.stop()
    finishPlayback(false)
  }

  private func finishPlayback(_ reachedEnd: Bool) {
    player = nil
    finished = nil
    let promise = playing
    playing = nil
    promise?.resolve(reachedEnd)
  }
}

private class FinishedPlaying: NSObject, AVAudioPlayerDelegate {
  private let done: () -> Void

  init(done: @escaping () -> Void) {
    self.done = done
  }

  func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
    done()
  }
}
