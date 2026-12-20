import Capacitor
import LocalAuthentication
import Security

/// Opens the POS with Face ID or Touch ID (resources/js/pos-app/biometric.js). What proves who is selling is kept in
/// the Keychain, where iOS gives it back only after a face or finger match. It never leaves this device, and iOS
/// drops it when someone adds or removes a face or finger.
@objc(BiometricPlugin)
class BiometricPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "BiometricPlugin"
    let jsName = "Biometric"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise)
    ]

    private func query(_ account: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "dev.slipa.soipos.pos-seller", kSecAttrAccount: account]
    }

    private func account(_ call: CAPPluginCall) -> String? {
        guard let account = call.getString("account"), !account.isEmpty else {
            call.reject("Missing account")
            return nil
        }
        return account
    }

    /// Can this device do it, and is it set up for this account? Never asks the user anything.
    @objc func status(_ call: CAPPluginCall) {
        guard let account = account(call) else { return }
        let context = LAContext()
        let available = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        let silent = LAContext()
        silent.interactionNotAllowed = true
        var search = query(account)
        search[kSecUseAuthenticationContext] = silent
        let found = SecItemCopyMatching(search as CFDictionary, nil)
        call.resolve([
            "available": available,
            "name": context.biometryType == .touchID ? "Touch ID" : "Face ID",
            "enrolled": available && (found == errSecSuccess || found == errSecInteractionNotAllowed)
        ])
    }

    /// Asks for the face or finger once, then keeps the secret behind it.
    @objc func save(_ call: CAPPluginCall) {
        guard let account = account(call) else { return }
        guard let secret = call.getString("secret")?.data(using: .utf8) else { return call.reject("Missing secret") }
        let context = LAContext()
        context.localizedFallbackTitle = "" // no "Enter Password" button: there is none
        context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: call.getString("reason") ?? "Set up") { ok, error in
            guard ok else { return self.refuse(call, error) }
            guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, .biometryCurrentSet, nil) else {
                return call.reject("The Keychain is not available", "failed")
            }
            SecItemDelete(self.query(account) as CFDictionary)
            var item = self.query(account)
            item[kSecValueData] = secret
            item[kSecAttrAccessControl] = access
            let result = SecItemAdd(item as CFDictionary, nil)
            result == errSecSuccess ? call.resolve() : call.reject("Could not save to the Keychain (\(result))", "failed")
        }
    }

    /// The match is checked here first; the Keychain then checks it again by itself, with the same (one) question.
    @objc func read(_ call: CAPPluginCall) {
        guard let account = account(call) else { return }
        let context = LAContext()
        context.localizedFallbackTitle = ""
        context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: call.getString("reason") ?? "Unlock") { ok, error in
            guard ok else { return self.refuse(call, error) }
            var search = self.query(account)
            search[kSecReturnData] = true
            search[kSecUseAuthenticationContext] = context
            var data: CFTypeRef?
            switch SecItemCopyMatching(search as CFDictionary, &data) {
            case errSecSuccess:
                guard let data = data as? Data, let secret = String(data: data, encoding: .utf8) else { return call.reject("Damaged", "missing") }
                call.resolve(["secret": secret])
            case errSecItemNotFound: call.reject("Not set up", "missing")
            case let other: call.reject("Not recognised (\(other))", "failed")
            }
        }
    }

    @objc func remove(_ call: CAPPluginCall) {
        guard let account = account(call) else { return }
        SecItemDelete(query(account) as CFDictionary)
        call.resolve()
    }

    private func refuse(_ call: CAPPluginCall, _ error: Error?) {
        let cancelled: [LAError.Code] = [.userCancel, .appCancel, .systemCancel, .userFallback]
        let code = (error as? LAError)?.code
        call.reject(error?.localizedDescription ?? "Not recognised", code.map(cancelled.contains) == true ? "cancelled" : "failed")
    }
}
