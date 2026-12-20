import Capacitor
import CoreBluetooth
import UIKit

/// Prints on a Bluetooth receipt printer (resources/js/pos-app/printer.js makes the print commands). Apple only lets
/// apps talk to Bluetooth LE printers, so this finds those; they do not have to be paired in the iPhone's settings.
@objc(ReceiptPrinterPlugin)
class ReceiptPrinterPlugin: CAPPlugin, CAPBridgedPlugin, CBCentralManagerDelegate, CBPeripheralDelegate {
    let identifier = "ReceiptPrinterPlugin"
    let jsName = "ReceiptPrinter"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "search", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pdfToImages", returnType: CAPPluginReturnPromise)
    ]

    /// Where receipt printers take their data, most specific first. Others: the first place that can be written to.
    private static let printerWrites = ["2AF1", "FF02", "49535343-8841-43F4-A8D4-ECBE34729BB3", "BEF8D6C9-9C21-4C9E-B632-BD58C1009F9F", "AE01", "FFF2", "FFE1"].map(CBUUID.init(string:))
    private static let printerServices = Set(["18F0", "FF00", "49535343-FE7D-4AE5-8FA9-9FAFD205E455", "E7810A71-73AE-499D-8C15-FAA9AEF0C3F2", "AE30"].map(CBUUID.init(string:)))
    private static let notPrinting = Set(["1800", "1801", "180A", "180F"].map(CBUUID.init(string:)))

    private var central: CBCentralManager?
    private var whenReady: [(CAPPluginCall, () -> Void)] = []
    private var searching = false
    private var found: [UUID: (name: String, printer: Bool, signal: Int)] = [:]

    private struct Job { let id: UUID; let call: CAPPluginCall; let data: Data; var sent = 0; var progress = Date() }
    private var job: Job?
    private var printer: CBPeripheral?
    private var output: CBCharacteristic?
    private var servicesLeft = 0
    private var hangUp: DispatchWorkItem?

    // MARK: - Bluetooth on and allowed

    private func ready(_ call: CAPPluginCall, _ then: @escaping () -> Void) {
        DispatchQueue.main.async {
            if self.central == nil { self.central = CBCentralManager(delegate: self, queue: .main) } // asks for permission
            self.whenReady.append((call, then))
            self.checkState()
        }
    }

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        if central.state != .poweredOn { finish("The printer was disconnected", "failed") }
        checkState()
    }

    private func checkState() {
        guard let state = central?.state, state != .unknown, state != .resetting else { return } // an answer follows
        let waiting = whenReady
        whenReady = []
        for (call, then) in waiting {
            switch state {
            case .poweredOn: then()
            case .unauthorized: call.reject("Bluetooth is not allowed for SoiPOS", "denied")
            case .poweredOff: call.reject("Bluetooth is off", "off")
            default: call.reject("This device has no Bluetooth", "none")
            }
        }
    }

    // MARK: - Finding printers

    @objc func search(_ call: CAPPluginCall) {
        ready(call) {
            guard !self.searching else { return call.reject("Already searching", "busy") }
            self.searching = true
            self.found = [:]
            self.central?.scanForPeripherals(withServices: nil)
            DispatchQueue.main.asyncAfter(deadline: .now() + 6) {
                self.central?.stopScan()
                self.searching = false
                let sorted = self.found.sorted { ($0.value.printer ? 1 : 0, $0.value.signal) > ($1.value.printer ? 1 : 0, $1.value.signal) }
                call.resolve(["devices": sorted.map { ["id": $0.key.uuidString, "name": $0.value.name, "printer": $0.value.printer] }])
            }
        }
    }

    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi: NSNumber) {
        guard let name = advertisementData[CBAdvertisementDataLocalNameKey] as? String ?? peripheral.name, !name.isEmpty else { return }
        let services = advertisementData[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID] ?? []
        let printer = !Self.printerServices.isDisjoint(with: services) || found[peripheral.identifier]?.printer == true
        found[peripheral.identifier] = (name, printer, rssi.intValue)
    }

    // MARK: - Printing

    @objc func send(_ call: CAPPluginCall) {
        guard let id = UUID(uuidString: call.getString("id") ?? ""), let data = Data(base64Encoded: call.getString("data") ?? ""), !data.isEmpty else {
            return call.reject("Nothing to print", "failed")
        }
        ready(call) {
            guard self.job == nil else { return call.reject("The printer is still busy", "busy") }
            self.hangUp?.cancel()
            self.job = Job(id: id, call: call, data: data)
            self.watch()
            if let printer = self.printer, printer.identifier == id, printer.state == .connected, self.output != nil { return self.write() }
            self.disconnect()
            guard let printer = self.central?.retrievePeripherals(withIdentifiers: [id]).first else { return self.finish("The printer was not found", "missing") }
            self.printer = printer
            printer.delegate = self
            self.central?.connect(printer)
        }
    }

    /// Gives up when nothing happens for a while: printer off, out of reach, or in use by another phone.
    private func watch() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
            guard let job = self.job else { return }
            guard Date().timeIntervalSince(job.progress) < 12 else {
                self.disconnect()
                return self.finish("The printer does not answer", "missing")
            }
            self.watch()
        }
    }

    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        guard peripheral == printer else { return }
        job?.progress = Date()
        peripheral.discoverServices(nil)
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        guard peripheral == printer else { return }
        finish("The printer could not be reached", "missing")
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        guard peripheral == printer else { return }
        printer = nil
        output = nil
        finish("The printer was disconnected", "failed")
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        let services = (peripheral.services ?? []).filter { !Self.notPrinting.contains($0.uuid) }
        guard !services.isEmpty else { return unusable() }
        servicesLeft = services.count
        services.forEach { peripheral.discoverCharacteristics(nil, for: $0) }
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        servicesLeft -= 1
        guard servicesLeft == 0, peripheral == printer else { return }
        let writable = (peripheral.services ?? []).filter { !Self.notPrinting.contains($0.uuid) }.flatMap { $0.characteristics ?? [] }
            .filter { !$0.properties.isDisjoint(with: [.write, .writeWithoutResponse]) }
        output = Self.printerWrites.lazy.compactMap { uuid in writable.first { $0.uuid == uuid } }.first ?? writable.first
        output == nil ? unusable() : write()
    }

    private func unusable() {
        disconnect()
        finish("This device is not a receipt printer SoiPOS can use", "unsupported")
    }

    /// Small pieces at a pace cheap printers keep up with; they have little memory and do not say when it is full.
    private func write() {
        guard let printer = printer, let output = output, let job = job else { return }
        guard job.sent < job.data.count else {
            // The last pieces are still on their way to the printer.
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self.done() }
            return
        }
        let quick = output.properties.contains(.writeWithoutResponse)
        if quick && !printer.canSendWriteWithoutResponse {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.02) { self.write() }
            return
        }
        let end = min(job.sent + min(printer.maximumWriteValueLength(for: .withoutResponse), 180), job.data.count)
        printer.writeValue(job.data.subdata(in: job.sent..<end), for: output, type: quick ? .withoutResponse : .withResponse)
        self.job?.sent = end
        self.job?.progress = Date()
        if quick { DispatchQueue.main.asyncAfter(deadline: .now() + 0.01) { self.write() } }
    }

    func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
        guard peripheral == printer, characteristic == output else { return }
        if let error = error { return finish(error.localizedDescription, "failed") }
        write()
    }

    private func done() {
        guard let call = job?.call else { return }
        job = nil
        call.resolve()
        // Stays connected a moment for the next receipt, then lets other phones use the printer.
        let work = DispatchWorkItem { self.disconnect() }
        hangUp = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 20, execute: work)
    }

    private func finish(_ message: String, _ code: String) {
        guard let call = job?.call else { return }
        job = nil
        call.reject(message, code)
    }

    private func disconnect() {
        let old = printer
        printer = nil
        output = nil
        if let old = old { central?.cancelPeripheralConnection(old) }
    }

    // MARK: - PDF receipts as pictures

    @objc func pdfToImages(_ call: CAPPluginCall) {
        let scale = CGFloat(call.getDouble("dotsPerMm") ?? 8) * 25.4 / 72
        guard let data = Data(base64Encoded: call.getString("data") ?? ""), let provider = CGDataProvider(data: data as CFData),
              let pdf = CGPDFDocument(provider), pdf.numberOfPages > 0 else { return call.reject("The receipt could not be read", "failed") }
        let images: [String] = (1...pdf.numberOfPages).compactMap { number in
            guard let page = pdf.page(at: number) else { return nil }
            let box = page.getBoxRect(.mediaBox)
            let size = CGSize(width: (box.width * scale).rounded(), height: (box.height * scale).rounded())
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            format.opaque = true
            return UIGraphicsImageRenderer(size: size, format: format).pngData { renderer in
                UIColor.white.setFill()
                renderer.fill(CGRect(origin: .zero, size: size))
                let context = renderer.cgContext
                context.translateBy(x: 0, y: size.height)
                context.scaleBy(x: scale, y: -scale)
                context.translateBy(x: -box.minX, y: -box.minY)
                context.drawPDFPage(page)
            }.base64EncodedString()
        }
        call.resolve(["images": images])
    }
}
