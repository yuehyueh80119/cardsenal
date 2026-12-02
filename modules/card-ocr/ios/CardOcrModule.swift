import ExpoModulesCore
import ImageIO
import Vision

/// On-device text recognition with Apple's Vision framework.
/// Works offline and in the iOS Simulator on Apple Silicon (unlike Google ML Kit).
public class CardOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CardOcr")

    /// Returns the recognized lines of an image file, each with its top edge as a
    /// 0...1 fraction of the (upright) image height.
    AsyncFunction("recognizeTextAsync") { (uri: String) -> [[String: Any]] in
      guard let url = URL(string: uri), url.isFileURL || uri.hasPrefix("/") else {
        throw InvalidUriException(uri)
      }
      let fileUrl = url.isFileURL ? url : URL(fileURLWithPath: uri)
      guard
        let source = CGImageSourceCreateWithURL(fileUrl as CFURL, nil),
        let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
      else {
        throw ImageLoadException(uri)
      }
      let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
      let rawOrientation = (props?[kCGImagePropertyOrientation] as? UInt32) ?? 1
      let orientation = CGImagePropertyOrientation(rawValue: rawOrientation) ?? .up

      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      // Card names are proper nouns; autocorrect would "fix" them into other words.
      request.usesLanguageCorrection = false
      request.recognitionLanguages = ["en-US"]

      let handler = VNImageRequestHandler(cgImage: image, orientation: orientation, options: [:])
      try handler.perform([request])

      let observations = request.results ?? []
      return observations.compactMap { obs -> [String: Any]? in
        guard let text = obs.topCandidates(1).first?.string else { return nil }
        // Vision boxes are normalized with the origin at the bottom-left.
        let box = obs.boundingBox
        return [
          "text": text,
          "top": Double(1 - box.origin.y - box.height),
          "left": Double(box.origin.x),
          "height": Double(box.height),
        ]
      }
    }
  }
}

final class InvalidUriException: GenericException<String> {
  override var reason: String { "Not a local file URI: \(param)" }
}

final class ImageLoadException: GenericException<String> {
  override var reason: String { "Could not load image at \(param)" }
}
