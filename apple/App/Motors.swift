import CoreHaptics
import GameController

/// The motors of a controller, and an iPhone's own.
@MainActor
final class Motors {
    private var grips: [CHHapticEngine] = []
    private weak var pad: GCController?
    private var phone: CHHapticEngine?

    #if os(macOS)
    static let phoneHasMotor = false
    #else
    static let phoneHasMotor = CHHapticEngine.capabilitiesForHardware().supportsHaptics
    #endif

    /// Whether the controller in use can rumble.
    var ready: Bool { GCController.current?.haptics != nil }

    func rumble(ms: Double, strong: Double, weak: Double) {
        guard let now = GCController.current, let haptics = now.haptics else { return }
        if now !== pad {
            pad = now
            let both = haptics.supportedLocalities
            let where_: [GCHapticsLocality] = both.contains(.leftHandle) && both.contains(.rightHandle) ? [.leftHandle, .rightHandle] : [.default]
            grips = where_.compactMap { haptics.createEngine(withLocality: $0) }
            for engine in grips { prepare(engine) }
        }
        // The left grip holds the heavy motor, the right one the light one.
        let force = grips.count == 2 ? [strong, weak] : [max(strong, weak)]
        for (engine, k) in zip(grips, force) where k > 0.01 {
            play([CHHapticEvent(eventType: .hapticContinuous, parameters: [.init(parameterID: .hapticIntensity, value: Float(min(1, k))), .init(parameterID: .hapticSharpness, value: k == weak ? 0.7 : 0.2)], relativeTime: 0, duration: ms / 1000)], on: engine)
        }
    }

    /// A pattern as browsers have it: buzz, rest, buzz, in thousandths of a second.
    func buzz(_ pattern: [Double]) {
        guard Self.phoneHasMotor else { return }
        if phone == nil {
            phone = try? CHHapticEngine()
            phone?.playsHapticsOnly = true
            if let phone { prepare(phone) }
        }
        guard let phone else { return }
        var at = 0.0
        var events: [CHHapticEvent] = []
        for (i, ms) in pattern.enumerated() {
            if i % 2 == 0, ms > 0 {
                // The game's lengths are made for motors that need time to spin up; this one is felt at once.
                let short = ms <= 25
                events.append(CHHapticEvent(eventType: short ? .hapticTransient : .hapticContinuous, parameters: [.init(parameterID: .hapticIntensity, value: Float(min(1, 0.35 + ms / 90))), .init(parameterID: .hapticSharpness, value: short ? 0.6 : 0.35)], relativeTime: at / 1000, duration: ms / 1000))
            }
            at += ms
        }
        if !events.isEmpty { play(events, on: phone) }
    }

    private func prepare(_ engine: CHHapticEngine) {
        engine.isAutoShutdownEnabled = true
        engine.resetHandler = { [weak engine] in try? engine?.start() }
    }

    private func play(_ events: [CHHapticEvent], on engine: CHHapticEngine) {
        do {
            try engine.start()
            try engine.makePlayer(with: CHHapticPattern(events: events, parameters: [])).start(atTime: CHHapticTimeImmediate)
        } catch {
            // The controller has gone, or something else holds the motor: the game goes on without.
        }
    }
}
