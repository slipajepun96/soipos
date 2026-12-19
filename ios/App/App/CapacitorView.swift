import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AppViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Pages put the cursor in the search or code box so that a scanner can type into it. As in Safari,
/// that must not open the on-screen keyboard over the page; only a tap does.
class AppViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        webView?.capacitor.setKeyboardShouldRequireUserInteraction(true)
    }
}
