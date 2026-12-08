import ARKit
import AVFoundation
import ExpoModulesCore
import QuartzCore

// Reads the face during a Practice turn, as numbers only. ARKit turns each
// camera frame into blendshapes, 0 to 1 readings of muscle groups like jaw open
// or lips pressed. Those numbers are all this keeps. No image is stored, sent
// or shown, and the session stops when the turn does.
//
// Times count from start(), which JS calls right after the microphone starts,
// so a face row and the recording line up to within a few frames.
public class OnsetFaceModule: Module {
  private var session: ARSession?
  private var reader: FaceReader?

  public func definition() -> ModuleDefinition {
    Name("OnsetFace")

    Function("supported") { () -> Bool in
      ARFaceTrackingConfiguration.isSupported
    }

    AsyncFunction("permission") { () -> String in
      switch AVCaptureDevice.authorizationStatus(for: .video) {
      case .authorized: return "granted"
      case .notDetermined: return "undetermined"
      default: return "denied"
      }
    }

    AsyncFunction("requestPermission") { (promise: Promise) in
      AVCaptureDevice.requestAccess(for: .video) { granted in
        promise.resolve(granted)
      }
    }

    AsyncFunction("start") { () -> Bool in
      self.end()
      guard ARFaceTrackingConfiguration.isSupported,
        AVCaptureDevice.authorizationStatus(for: .video) == .authorized
      else { return false }
      let reader = FaceReader(start: CACurrentMediaTime())
      let session = ARSession()
      session.delegate = reader
      session.delegateQueue = reader.queue
      let config = ARFaceTrackingConfiguration()
      config.isLightEstimationEnabled = false
      config.maximumNumberOfTrackedFaces = 1
      session.run(config, options: [.resetTracking, .removeExistingAnchors])
      self.session = session
      self.reader = reader
      return true
    }.runOnQueue(.main)

    AsyncFunction("stop") { () -> [String: Any] in
      let reader = self.reader
      self.end()
      return reader?.collected() ?? ["keys": FaceReader.keys, "rows": [[Double]]()]
    }.runOnQueue(.main)

    AsyncFunction("cancel") { () in
      self.end()
    }.runOnQueue(.main)

    OnDestroy {
      self.session?.pause()
    }
  }

  private func end() {
    session?.pause()
    session?.delegate = nil
    session = nil
    reader = nil
  }
}

final class FaceReader: NSObject, ARSessionDelegate {
  static let shapes: [ARFaceAnchor.BlendShapeLocation] = [
    .jawOpen,
    .mouthPressLeft, .mouthPressRight,
    .mouthRollLower, .mouthRollUpper,
    .mouthFunnel, .mouthPucker, .mouthClose,
    .eyeSquintLeft, .eyeSquintRight,
    .eyeBlinkLeft, .eyeBlinkRight,
    .browDownLeft, .browDownRight,
    .noseSneerLeft, .noseSneerRight,
  ]
  static var keys: [String] { shapes.map { $0.rawValue } }

  let queue = DispatchQueue(label: "onset.face")
  private let start: TimeInterval
  private var rows: [[Double]] = []
  private var last: TimeInterval = -1
  private let most = 30 * 300  // five minutes of rows, far past any Practice turn

  init(start: TimeInterval) {
    self.start = start
  }

  // ARFrame.timestamp runs on the same uptime clock as CACurrentMediaTime.
  // Frames arrive at 60 a second, and every other one is enough.
  func session(_ session: ARSession, didUpdate frame: ARFrame) {
    let t = frame.timestamp - start
    guard t >= 0, t - last >= 0.03, rows.count < most else { return }
    last = t
    var row: [Double] = [(t * 1000).rounded() / 1000]
    if let face = frame.anchors.lazy.compactMap({ $0 as? ARFaceAnchor }).first, face.isTracked {
      row.append(1)
      for shape in Self.shapes {
        row.append(((face.blendShapes[shape]?.doubleValue ?? 0) * 1000).rounded() / 1000)
      }
    } else {
      row.append(0)
      row.append(contentsOf: Array(repeating: 0, count: Self.shapes.count))
    }
    rows.append(row)
  }

  func collected() -> [String: Any] {
    queue.sync { ["keys": Self.keys, "rows": rows] }
  }
}
