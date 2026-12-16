import ExpoModulesCore
import QuartzCore
import UIKit

// The voice line. Drawn here, straight from the microphone, so nothing the rest
// of the app is busy with can hold it up or make it lie.
//
// This is src/voice-line.ts in Swift, same names and same numbers. The browser
// build and the tests run that one. Change both together.
struct VoiceLine {
  static let keep = 900
  static let lag = 0.05
  static let quietest = 0.0012
  static let usualAt = 0.42

  private var pts = [Float](repeating: 0, count: VoiceLine.keep)
  private var wrote = 0
  private(set) var shown = 0.0
  private(set) var usual: Double
  private var floor = VoiceLine.quietest / 2
  private var spoken: Double
  private var gain: Double

  init(usual: Double) {
    self.usual = usual > 0 ? usual : 0.05
    spoken = usual > 0 ? 0.4 : 0 // a voice it knows already needs less finding
    gain = VoiceLine.usualAt / self.usual
  }

  mutating func hear(_ batch: [Float]) {
    var i = 0
    while i + 1 < batch.count {
      pts[wrote % VoiceLine.keep] = batch[i]
      pts[(wrote + 1) % VoiceLine.keep] = batch[i + 1]
      wrote += 2
      let peak = Double(max(abs(batch[i]), abs(batch[i + 1])))
      i += 2
      floor += (peak - floor) * (peak < floor ? 0.2 : 0.002)
      if peak < max(VoiceLine.quietest * 2, floor * 4) { continue }
      let k = spoken < 0.4 ? 0.3 : spoken < 1.5 ? 0.05 : 0.0006
      usual = max(VoiceLine.quietest * 4, usual * exp(peak > usual ? k * 0.7 : -k * 0.3))
      spoken += Waveform.bucket
    }
  }

  mutating func roll(_ dt: Double) {
    let rate = 2 / Waveform.bucket
    let want = Double(wrote) - VoiceLine.lag * rate
    shown += dt * rate
    let off = want - shown
    if abs(off) > rate * 0.4 { shown = want } else { shown += off * min(1, dt * 4) }
    shown = max(0, min(shown, Double(wrote)))
    gain += (VoiceLine.usualAt / usual - gain) * min(1, dt * 5)
  }

  // Linear to four fifths of the height, then easing so it can't clip.
  static func height(_ v: Double) -> Double {
    let a = abs(v)
    let h = a <= 0.8 ? a : 0.8 + 0.2 * tanh((a - 0.8) / 0.2)
    return v < 0 ? -h : h
  }

  func at(_ n: Int) -> Double {
    if n < 0 || n >= wrote || n < wrote - VoiceLine.keep { return 0 }
    return VoiceLine.height(Double(pts[n % VoiceLine.keep]) * gain)
  }
}

final class VoiceLineView: ExpoView {
  // Points a second. The line crosses a phone in a little over two seconds.
  private static let speed = 180.0

  private let stage = UIView()
  private let shape = CAShapeLayer()
  private let fade = CAGradientLayer()
  private var link: CADisplayLink?
  private var last: CFTimeInterval = 0
  private var batch: [Float] = []
  private var line = VoiceLine(usual: 0)
  private var started = false

  // Where the scale starts: what this person's voice measured last time.
  var usual = 0.0 {
    didSet { if !started { line = VoiceLine(usual: usual) } }
  }

  var color: UIColor = .white {
    didSet { shape.strokeColor = color.cgColor }
  }

  // What their voice measures now, to start from next time.
  var measured: Double { line.usual }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
    stage.isUserInteractionEnabled = false
    shape.fillColor = nil
    shape.strokeColor = color.cgColor
    shape.lineWidth = 1.6
    shape.lineJoin = .round
    shape.lineCap = .round
    stage.layer.addSublayer(shape)
    // It fades out on the left as it leaves.
    fade.startPoint = CGPoint(x: 0, y: 0.5)
    fade.endPoint = CGPoint(x: 1, y: 0.5)
    fade.colors = [UIColor.clear.cgColor, UIColor.black.cgColor, UIColor.black.cgColor]
    fade.locations = [0, 0.34, 1]
    stage.layer.mask = fade
    addSubview(stage)
  }

  deinit {
    link?.invalidate()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    stage.frame = bounds
    shape.frame = stage.bounds
    fade.frame = stage.bounds
    CATransaction.commit()
    trace()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    link?.invalidate()
    link = nil
    guard window != nil else { return }
    last = 0
    let next = CADisplayLink(target: Tick(self), selector: #selector(Tick.fire(_:)))
    next.add(to: .main, forMode: .common)
    link = next
  }

  fileprivate func tick(_ now: CFTimeInterval) {
    let dt = last > 0 ? min(0.1, now - last) : 1.0 / 60
    last = now
    Waveform.shared.take(into: &batch)
    if !batch.isEmpty {
      started = true
      line.hear(batch)
    }
    guard started else { return }
    line.roll(dt)
    trace()
  }

  private func trace() {
    let width = Double(bounds.width)
    let half = Double(bounds.height) / 2
    guard width > 0, half > 0 else { return }
    let step = VoiceLineView.speed * Waveform.bucket / 2
    let newest = Int(line.shown)
    let edge = width - (line.shown - Double(newest)) * step
    let path = CGMutablePath()
    path.move(to: CGPoint(x: width, y: half - (half - 2) * line.at(newest)))
    var n = newest
    var x = edge
    while x > -step {
      path.addLine(to: CGPoint(x: x, y: half - (half - 2) * line.at(n)))
      x -= step
      n -= 1
    }
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    shape.path = path
    CATransaction.commit()
  }
}

// A display link holds on to its target, so it gets this and not the view.
private final class Tick: NSObject {
  private weak var view: VoiceLineView?

  init(_ view: VoiceLineView) {
    self.view = view
  }

  @objc func fire(_ link: CADisplayLink) {
    guard let view else {
      link.invalidate()
      return
    }
    view.tick(link.timestamp)
  }
}
