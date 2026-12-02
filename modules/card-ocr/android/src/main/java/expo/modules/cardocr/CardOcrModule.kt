package expo.modules.cardocr

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/** On-device text recognition with Google ML Kit (bundled Latin model, works offline). */
class CardOcrModule : Module() {
  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  override fun definition() = ModuleDefinition {
    Name("CardOcr")

    // Returns the recognized lines of an image file, each with its top edge as a
    // 0..1 fraction of the (upright) image height.
    AsyncFunction("recognizeTextAsync") { uri: String, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val parsed = if (uri.startsWith("/")) Uri.fromFile(File(uri)) else Uri.parse(uri)
      // fromFilePath applies the EXIF rotation; bounding boxes are in upright coordinates.
      val image = InputImage.fromFilePath(context, parsed)
      val rotated = image.rotationDegrees == 90 || image.rotationDegrees == 270
      val w = (if (rotated) image.height else image.width).toDouble()
      val h = (if (rotated) image.width else image.height).toDouble()

      recognizer.process(image)
        .addOnSuccessListener { result ->
          val lines = result.textBlocks.flatMap { it.lines }.map { line ->
            val box = line.boundingBox
            mapOf(
              "text" to line.text,
              "top" to (box?.top?.div(h) ?: 0.0),
              "left" to (box?.left?.div(w) ?: 0.0),
              "height" to (box?.height()?.div(h) ?: 0.0),
            )
          }
          promise.resolve(lines)
        }
        .addOnFailureListener { e -> promise.reject("ERR_OCR", e.message ?: "Text recognition failed", e) }
    }
  }
}
