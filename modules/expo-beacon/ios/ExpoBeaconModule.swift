import CoreLocation
import ExpoModulesCore

// iOS에서는 CoreLocation ranging으로 등록된 UUID의 iBeacon을 감지한다.
public class ExpoBeaconModule: Module {
  private var locationManager: CLLocationManager?
  private var delegate: BeaconLocationDelegate?
  private var pendingAuthorizationPromises: [Promise] = []

  public func definition() -> ModuleDefinition {
    Name("ExpoBeacon")

    Events("onBeacons", "onError")

    OnCreate {
      DispatchQueue.main.async {
        self.setUpManagerIfNeeded()
      }
    }

    OnDestroy {
      DispatchQueue.main.async {
        self.stopAllRanging()
      }
    }

    AsyncFunction("requestAuthorization") { (promise: Promise) in
      let manager = self.setUpManagerIfNeeded()
      let status = manager.authorizationStatus
      if status == .notDetermined {
        self.pendingAuthorizationPromises.append(promise)
        manager.requestWhenInUseAuthorization()
      } else {
        promise.resolve(Self.authorizationString(status))
      }
    }.runOnQueue(.main)

    Function("isRangingAvailable") { () -> Bool in
      return CLLocationManager.isRangingAvailable()
    }

    // 기존 API 호환용
    Function("startRanging") { (uuidString: String) in
      DispatchQueue.main.async {
        self.startRangingForUuids([uuidString])
      }
    }

    // 서버에서 조회한 여러 UUID를 동시에 ranging한다.
    Function("startRangingMultiple") { (uuidStrings: [String]) in
      DispatchQueue.main.async {
        self.startRangingForUuids(uuidStrings)
      }
    }

    Function("stopRanging") {
      DispatchQueue.main.async {
        self.stopAllRanging()
      }
    }
  }

  private func startRangingForUuids(_ uuidStrings: [String]) {
    let manager = setUpManagerIfNeeded()
    stopAllRanging()

    var seen = Set<UUID>()
    for uuidString in uuidStrings {
      guard let uuid = UUID(uuidString: uuidString) else {
        sendEvent("onError", ["message": "Invalid beacon UUID: \(uuidString)"])
        continue
      }
      guard seen.insert(uuid).inserted else { continue }
      manager.startRangingBeacons(satisfying: CLBeaconIdentityConstraint(uuid: uuid))
    }
  }

  @discardableResult
  private func setUpManagerIfNeeded() -> CLLocationManager {
    if let manager = locationManager {
      return manager
    }
    let manager = CLLocationManager()
    let delegate = BeaconLocationDelegate(module: self)
    manager.delegate = delegate
    self.locationManager = manager
    self.delegate = delegate
    return manager
  }

  private func stopAllRanging() {
    guard let manager = locationManager else { return }
    for constraint in manager.rangedBeaconConstraints {
      manager.stopRangingBeacons(satisfying: constraint)
    }
  }

  fileprivate func handleAuthorizationChange(_ status: CLAuthorizationStatus) {
    if status == .notDetermined { return }
    let result = Self.authorizationString(status)
    let promises = pendingAuthorizationPromises
    pendingAuthorizationPromises.removeAll()
    for promise in promises {
      promise.resolve(result)
    }
  }

  fileprivate func handleRanged(_ beacons: [CLBeacon]) {
    let payload: [[String: Any]] = beacons.map { beacon in
      [
        "uuid": beacon.uuid.uuidString,
        "major": beacon.major.intValue,
        "minor": beacon.minor.intValue,
        "rssi": beacon.rssi,
        "proximity": Self.proximityString(beacon.proximity),
        "accuracy": beacon.accuracy,
      ]
    }
    sendEvent("onBeacons", ["beacons": payload])
  }

  fileprivate func handleRangingError(_ error: Error) {
    sendEvent("onError", ["message": error.localizedDescription])
  }

  private static func authorizationString(_ status: CLAuthorizationStatus) -> String {
    switch status {
    case .authorizedAlways, .authorizedWhenInUse:
      return "granted"
    case .restricted:
      return "restricted"
    default:
      return "denied"
    }
  }

  private static func proximityString(_ proximity: CLProximity) -> String {
    switch proximity {
    case .immediate: return "immediate"
    case .near: return "near"
    case .far: return "far"
    default: return "unknown"
    }
  }
}

private class BeaconLocationDelegate: NSObject, CLLocationManagerDelegate {
  weak var module: ExpoBeaconModule?

  init(module: ExpoBeaconModule) {
    self.module = module
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    module?.handleAuthorizationChange(manager.authorizationStatus)
  }

  func locationManager(
    _ manager: CLLocationManager,
    didRange beacons: [CLBeacon],
    satisfying beaconConstraint: CLBeaconIdentityConstraint
  ) {
    module?.handleRanged(beacons)
  }

  func locationManager(
    _ manager: CLLocationManager,
    didFailRangingFor beaconConstraint: CLBeaconIdentityConstraint,
    error: Error
  ) {
    module?.handleRangingError(error)
  }
}
