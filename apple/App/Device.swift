import Foundation
import Metal
#if os(macOS)
import IOKit
#endif

/// What the game wants to know about the device, to pick its graphics: src/systems/apple.ts reads it.
enum Device {
    static func facts() -> [String: Any] {
        let chip = MTLCreateSystemDefaultDevice()
        return [
            "os": os,
            "version": Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "",
            "api": ProcessInfo.processInfo.operatingSystemVersion.majorVersion,
            "ramMb": Int(ProcessInfo.processInfo.physicalMemory / 1_048_576),
            "chip": chip?.name ?? "",
            "gpuCores": gpuCores(),
            "gpuFamily": chip.map(family) ?? 0,
        ]
    }

    /// What can change while the game is open. The heat goes by Android's numbers, which the game knows: 0, 1, 3 and 4.
    static func state() -> [String: Any] {
        let info = ProcessInfo.processInfo
        let heat = switch info.thermalState {
        case .nominal: 0
        case .fair: 1
        case .serious: 3
        case .critical: 4
        @unknown default: 1
        }
        return ["saver": info.isLowPowerModeEnabled, "heat": heat, "mode": "standard"]
    }

    private static var os: String {
        #if os(macOS)
        "mac"
        #else
        "ios"
        #endif
    }

    /// Apple's number for the chip's generation: 7 for the M1 and A14, 8 for the M2 and A15, 9 for the M3 and A17.
    private static func family(_ chip: MTLDevice) -> Int {
        (1...12).last { n in MTLGPUFamily(rawValue: 1000 + n).map(chip.supportsFamily) ?? false } ?? 0
    }

    private static func gpuCores() -> Int {
        #if os(macOS)
        let gpu = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("AGXAccelerator"))
        guard gpu != 0 else { return 0 }
        defer { IOObjectRelease(gpu) }
        let count = IORegistryEntrySearchCFProperty(gpu, kIOServicePlane, "gpu-core-count" as CFString, kCFAllocatorDefault, IOOptionBits(kIORegistryIterateRecursively | kIORegistryIterateParents))
        return (count as? NSNumber)?.intValue ?? 0
        #else
        0
        #endif
    }
}
