import ExpoModulesCore
import Foundation

public final class PrivateStorageModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PrivateStorage")

    // ค่านี้ผูกกับโฟลเดอร์ จึงตั้งซ้ำทุกครั้งที่เปิดแอป เผื่อระบบสร้างโฟลเดอร์ใหม่
    Function("excludeFromBackup") { (uri: String) -> Bool in
      guard var url = URL(string: uri), url.isFileURL, FileManager.default.fileExists(atPath: url.path) else {
        return false
      }
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      do {
        try url.setResourceValues(values)
        return try url.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup ?? false
      } catch {
        return false
      }
    }
  }
}
