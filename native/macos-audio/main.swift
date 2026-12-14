import Foundation
import AVFoundation
import CoreAudio
import AudioToolbox

struct DeviceEntry: Codable {
    let id: String
    let name: String
}

struct DeviceListPayload: Codable {
    let inputs: [DeviceEntry]
    let outputs: [DeviceEntry]
    let defaultInput: String
    let defaultOutput: String
}

func emitStderr(_ obj: [String: Any]) {
    if let data = try? JSONSerialization.data(withJSONObject: obj),
       let str = String(data: data, encoding: .utf8) {
        FileHandle.standardError.write(Data((str + "\n").utf8))
    }
}

func getDeviceUID(_ deviceID: AudioDeviceID) -> String? {
    var addr = AudioObjectPropertyAddress(
        mSelector: kAudioDevicePropertyDeviceUID,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var uid: CFString = "" as CFString
    var size = UInt32(MemoryLayout<CFString>.size)
    let status = withUnsafeMutablePointer(to: &uid) { ptr in
        AudioObjectGetPropertyData(deviceID, &addr, 0, nil, &size, ptr)
    }
    return status == noErr ? (uid as String) : nil
}

func getDeviceName(_ deviceID: AudioDeviceID) -> String? {
    var addr = AudioObjectPropertyAddress(
        mSelector: kAudioObjectPropertyName,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var name: CFString = "" as CFString
    var size = UInt32(MemoryLayout<CFString>.size)
    let status = withUnsafeMutablePointer(to: &name) { ptr in
        AudioObjectGetPropertyData(deviceID, &addr, 0, nil, &size, ptr)
    }
    return status == noErr ? (name as String) : nil
}

func hasChannels(_ deviceID: AudioDeviceID, scope: AudioObjectPropertyScope) -> Bool {
    var addr = AudioObjectPropertyAddress(
        mSelector: kAudioDevicePropertyStreamConfiguration,
        mScope: scope,
        mElement: kAudioObjectPropertyElementMain
    )
    var size: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(deviceID, &addr, 0, nil, &size) == noErr, size > 0 else {
        return false
    }
    let raw = UnsafeMutableRawPointer.allocate(byteCount: Int(size), alignment: MemoryLayout<AudioBufferList>.alignment)
    defer { raw.deallocate() }
    guard AudioObjectGetPropertyData(deviceID, &addr, 0, nil, &size, raw) == noErr else {
        return false
    }
    let abl = UnsafeMutableAudioBufferListPointer(raw.assumingMemoryBound(to: AudioBufferList.self))
    return abl.contains(where: { $0.mNumberChannels > 0 })
}

func getDefaultDeviceID(selector: AudioObjectPropertySelector) -> AudioDeviceID {
    var addr = AudioObjectPropertyAddress(
        mSelector: selector,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var devID = AudioDeviceID(kAudioObjectUnknown)
    var size = UInt32(MemoryLayout<AudioDeviceID>.size)
    _ = AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size, &devID)
    return devID
}

func listAllDeviceIDs() -> [AudioDeviceID] {
    var addr = AudioObjectPropertyAddress(
        mSelector: kAudioHardwarePropertyDevices,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var size: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size) == noErr, size > 0 else {
        return []
    }
    let count = Int(size) / MemoryLayout<AudioDeviceID>.size
    var ids = Array<AudioDeviceID>(repeating: 0, count: count)
    guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size, &ids) == noErr else {
        return []
    }
    return ids
}

func listDevicesCommand() {
    var inputs: [DeviceEntry] = []
    var outputs: [DeviceEntry] = []

    for id in listAllDeviceIDs() {
        guard let uid = getDeviceUID(id), let name = getDeviceName(id) else { continue }
        // Exclude our own transient tap aggregate devices
        if name.hasPrefix("MeetingNotesTap") || uid.hasPrefix("MeetingNotesTap") { continue }
        if hasChannels(id, scope: kAudioDevicePropertyScopeInput) {
            inputs.append(DeviceEntry(id: uid, name: name))
        }
        if hasChannels(id, scope: kAudioDevicePropertyScopeOutput) {
            outputs.append(DeviceEntry(id: uid, name: name))
        }
    }

    let defIn = getDeviceUID(getDefaultDeviceID(selector: kAudioHardwarePropertyDefaultInputDevice)) ?? ""
    let defOut = getDeviceUID(getDefaultDeviceID(selector: kAudioHardwarePropertyDefaultOutputDevice)) ?? ""
    let payload = DeviceListPayload(inputs: inputs, outputs: outputs, defaultInput: defIn, defaultOutput: defOut)
    if let data = try? JSONEncoder().encode(payload) {
        FileHandle.standardOutput.write(data)
        FileHandle.standardOutput.write(Data("\n".utf8))
    }
}

/// Resample float/interleaved input buffers to canonical 16kHz 16-bit LE mono PCM and write to stdout.
final class PcmResampler {
    private let targetFormat: AVAudioFormat
    private var converter: AVAudioConverter?
    private var lastSourceFormat: AVAudioFormat?

    init() {
        targetFormat = AVAudioFormat(
            commonFormat: .pcmFormatInt16,
            sampleRate: 16000,
            channels: 1,
            interleaved: true
        )!
    }

    func process(buffer: AVAudioPCMBuffer) {
        let srcFmt = buffer.format
        if lastSourceFormat == nil || lastSourceFormat != srcFmt {
            converter = AVAudioConverter(from: srcFmt, to: targetFormat)
            lastSourceFormat = srcFmt
        }
        guard let conv = converter else { return }

        let ratio = targetFormat.sampleRate / max(srcFmt.sampleRate, 1.0)
        let outCap = AVAudioFrameCount(max(Double(buffer.frameLength) * ratio + 64.0, 256.0))
        guard let outBuf = AVAudioPCMBuffer(pcmFormat: targetFormat, frameCapacity: outCap) else { return }

        var consumed = false
        var err: NSError?
        let status = conv.convert(to: outBuf, error: &err) { _, outStatus in
            if consumed {
                outStatus.pointee = .noDataNow
                return nil
            }
            consumed = true
            outStatus.pointee = .haveData
            return buffer
        }

        if status == .error || outBuf.frameLength == 0 { return }
        guard let int16Ptr = outBuf.int16ChannelData?[0] else { return }
        let byteCount = Int(outBuf.frameLength) * MemoryLayout<Int16>.size
        let data = Data(bytes: int16Ptr, count: byteCount)
        FileHandle.standardOutput.write(data)
    }
}

func findDeviceID(byUID uid: String?) -> AudioDeviceID? {
    guard let uid = uid, !uid.isEmpty else { return nil }
    for id in listAllDeviceIDs() {
        if getDeviceUID(id) == uid || getDeviceName(id) == uid {
            return id
        }
    }
    return nil
}

func captureMicrophoneCommand(deviceUID: String?) {
    let engine = AVAudioEngine()
    if let devID = findDeviceID(byUID: deviceUID) {
        if let audioUnit = engine.inputNode.audioUnit {
            var mutableID = devID
            _ = AudioUnitSetProperty(
                audioUnit,
                kAudioOutputUnitProperty_CurrentDevice,
                kAudioUnitScope_Global,
                0,
                &mutableID,
                UInt32(MemoryLayout<AudioDeviceID>.size)
            )
        }
    }

    let inputNode = engine.inputNode
    let hwFormat = inputNode.outputFormat(forBus: 0)
    if hwFormat.sampleRate == 0 || hwFormat.channelCount == 0 {
        emitStderr(["type": "error", "message": "No microphone audio format available (check Microphone permission)."])
        exit(1)
    }

    let resampler = PcmResampler()
    inputNode.installTap(onBus: 0, bufferSize: 1600, format: hwFormat) { buffer, _ in
        resampler.process(buffer: buffer)
    }

    do {
        try engine.start()
        emitStderr(["type": "ready", "channel": "mic", "nativeSampleRate": hwFormat.sampleRate, "sampleRate": 16000])
    } catch {
        emitStderr(["type": "error", "message": "Failed to start microphone capture: \(error.localizedDescription)"])
        exit(1)
    }

    signal(SIGTERM) { _ in exit(0) }
    signal(SIGINT) { _ in exit(0) }
    RunLoop.main.run()
}

@available(macOS 14.2, *)
func captureSystemAudioCommand(deviceUID: String?) {
    let targetOutputID: AudioDeviceID = findDeviceID(byUID: deviceUID)
        ?? getDefaultDeviceID(selector: kAudioHardwarePropertyDefaultOutputDevice)
    let outputUID = getDeviceUID(targetOutputID) ?? ""

    // Create global CoreAudio Process Tap capturing all system audio
    let tapDesc = CATapDescription(stereoGlobalTapButExcludeProcesses: [])
    tapDesc.name = "MeetingNotesTap-\(ProcessInfo.processInfo.processIdentifier)"
    tapDesc.muteBehavior = .unmuted
    tapDesc.isPrivate = true

    var tapID = AudioObjectID(kAudioObjectUnknown)
    let tapStatus = AudioHardwareCreateProcessTap(tapDesc, &tapID)
    if tapStatus != noErr {
        emitStderr(["type": "error", "message": "AudioHardwareCreateProcessTap failed (OSStatus \(tapStatus)). Grant System Audio Recording permission in System Settings."])
        exit(1)
    }

    var tapUID: CFString = "" as CFString
    var tapUIDSize = UInt32(MemoryLayout<CFString>.size)
    var tapUIDAddr = AudioObjectPropertyAddress(
        mSelector: kAudioTapPropertyUID,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    _ = withUnsafeMutablePointer(to: &tapUID) { ptr in
        AudioObjectGetPropertyData(tapID, &tapUIDAddr, 0, nil, &tapUIDSize, ptr)
    }

    let aggUID = "MeetingNotesTapAgg-\(UUID().uuidString)"
    let aggDict: [String: Any] = [
        kAudioAggregateDeviceNameKey as String: "MeetingNotesTapAggregate",
        kAudioAggregateDeviceUIDKey as String: aggUID,
        kAudioAggregateDeviceMainSubDeviceKey as String: outputUID,
        kAudioAggregateDeviceIsPrivateKey as String: true,
        kAudioAggregateDeviceIsStackedKey as String: false,
        kAudioAggregateDeviceTapAutoStartKey as String: true,
        kAudioAggregateDeviceSubDeviceListKey as String: outputUID.isEmpty ? [] : [
            [kAudioSubDeviceUIDKey as String: outputUID]
        ],
        kAudioAggregateDeviceTapListKey as String: [
            [
                kAudioSubTapDriftCompensationKey as String: true,
                kAudioSubTapUIDKey as String: tapUID as String,
            ]
        ],
    ]

    var aggDeviceID = AudioDeviceID(kAudioObjectUnknown)
    let aggStatus = AudioHardwareCreateAggregateDevice(aggDict as CFDictionary, &aggDeviceID)
    if aggStatus != noErr {
        AudioHardwareDestroyProcessTap(tapID)
        emitStderr(["type": "error", "message": "AudioHardwareCreateAggregateDevice failed (OSStatus \(aggStatus))"])
        exit(1)
    }

    // Query tap stream format
    var fmtAddr = AudioObjectPropertyAddress(
        mSelector: kAudioTapPropertyFormat,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var asbd = AudioStreamBasicDescription()
    var asbdSize = UInt32(MemoryLayout<AudioStreamBasicDescription>.size)
    let fmtStatus = AudioObjectGetPropertyData(tapID, &fmtAddr, 0, nil, &asbdSize, &asbd)
    guard fmtStatus == noErr, let srcFormat = AVAudioFormat(streamDescription: &asbd) else {
        AudioHardwareDestroyAggregateDevice(aggDeviceID)
        AudioHardwareDestroyProcessTap(tapID)
        emitStderr(["type": "error", "message": "Could not read CoreAudio tap format (OSStatus \(fmtStatus))"])
        exit(1)
    }

    let resampler = PcmResampler()
    var ioProcID: AudioDeviceIOProcID?
    let ioStatus = AudioDeviceCreateIOProcIDWithBlock(&ioProcID, aggDeviceID, DispatchQueue.global(qos: .userInteractive)) { _, inInputData, _, _, _ in
        let abl = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: inInputData))
        guard let first = abl.first, first.mDataByteSize > 0 else { return }
        let bytesPerFrame = max(Int(asbd.mBytesPerFrame), 4)
        let frameCount = AVAudioFrameCount(Int(first.mDataByteSize) / bytesPerFrame)
        guard frameCount > 0, let pcm = AVAudioPCMBuffer(pcmFormat: srcFormat, frameCapacity: frameCount) else { return }
        pcm.frameLength = frameCount
        let dstList = UnsafeMutableAudioBufferListPointer(pcm.mutableAudioBufferList)
        for i in 0..<min(abl.count, dstList.count) {
            if let s = abl[i].mData, let d = dstList[i].mData {
                let n = min(Int(abl[i].mDataByteSize), Int(dstList[i].mDataByteSize))
                memcpy(d, s, n)
                dstList[i].mDataByteSize = UInt32(n)
            }
        }
        resampler.process(buffer: pcm)
    }

    guard ioStatus == noErr, let procID = ioProcID else {
        AudioHardwareDestroyAggregateDevice(aggDeviceID)
        AudioHardwareDestroyProcessTap(tapID)
        emitStderr(["type": "error", "message": "AudioDeviceCreateIOProcIDWithBlock failed (OSStatus \(ioStatus))"])
        exit(1)
    }

    let startStatus = AudioDeviceStart(aggDeviceID, procID)
    if startStatus != noErr {
        AudioDeviceDestroyIOProcID(aggDeviceID, procID)
        AudioHardwareDestroyAggregateDevice(aggDeviceID)
        AudioHardwareDestroyProcessTap(tapID)
        emitStderr(["type": "error", "message": "AudioDeviceStart failed (OSStatus \(startStatus))"])
        exit(1)
    }

    emitStderr(["type": "ready", "channel": "system", "nativeSampleRate": asbd.mSampleRate, "sampleRate": 16000, "backend": "coreaudio-tap"])

    let cleanup = {
        AudioDeviceStop(aggDeviceID, procID)
        AudioDeviceDestroyIOProcID(aggDeviceID, procID)
        AudioHardwareDestroyAggregateDevice(aggDeviceID)
        AudioHardwareDestroyProcessTap(tapID)
    }

    let sigTermSrc = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
    signal(SIGTERM, SIG_IGN)
    sigTermSrc.setEventHandler { cleanup(); exit(0) }
    sigTermSrc.resume()

    let sigIntSrc = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
    signal(SIGINT, SIG_IGN)
    sigIntSrc.setEventHandler { cleanup(); exit(0) }
    sigIntSrc.resume()

    RunLoop.main.run()
}

@main
struct MeetingNotesAudioMain {
    static func main() {
        let args = CommandLine.arguments
        var deviceUID: String? = nil
        if let idx = args.firstIndex(of: "--device"), idx + 1 < args.count {
            deviceUID = args[idx + 1]
        }

        if args.contains("--list-devices") {
            listDevicesCommand()
            return
        }
        if args.contains("--capture-mic") {
            captureMicrophoneCommand(deviceUID: deviceUID)
            return
        }
        if args.contains("--capture-system") {
            if #available(macOS 14.2, *) {
                captureSystemAudioCommand(deviceUID: deviceUID)
            } else {
                emitStderr(["type": "error", "message": "CoreAudio Process Tap requires macOS 14.2 or newer."])
                exit(1)
            }
            return
        }

        emitStderr(["type": "error", "message": "Usage: meeting-notes-audio [--list-devices | --capture-mic | --capture-system] [--device <uid>]"])
        exit(2)
    }
}
