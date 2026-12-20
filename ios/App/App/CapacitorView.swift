import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AppViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Pages put the cursor in the search or code box so that a scanner can type into it. As in Safari,
/// that must not open the on-screen keyboard over the page; only a tap does. Capacitor's own setting is "always
/// open" (false), and true means "never, not even for a tap", so clear it: nil leaves the choice to iOS.
class AppViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(BiometricPlugin())
        bridge?.registerPluginInstance(ReceiptPrinterPlugin())
        webView?.capacitor.setKeyboardShouldRequireUserInteraction(nil)
    }
}
