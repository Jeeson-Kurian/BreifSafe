import ExpoModulesCore
import Vision

public class BriefsafeOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BriefsafeOcr")

    AsyncFunction("recognize") { (uri: URL, promise: Promise) in
      let request = VNRecognizeTextRequest { request, error in
        if let error = error {
          promise.reject("ERR_OCR", error.localizedDescription)
          return
        }
        let observations = request.results as? [VNRecognizedTextObservation] ?? []
        let lines = observations.compactMap { $0.topCandidates(1).first?.string }
        promise.resolve(lines.joined(separator: "\n"))
      }
      request.recognitionLevel = .accurate
      request.usesLanguageCorrection = true
      request.recognitionLanguages = ["de-DE", "en-US"]

      DispatchQueue.global(qos: .userInitiated).async {
        do {
          // Vision reads the orientation stored in the image file.
          try VNImageRequestHandler(url: uri, options: [:]).perform([request])
        } catch {
          promise.reject("ERR_IMAGE", error.localizedDescription)
        }
      }
    }
  }
}
