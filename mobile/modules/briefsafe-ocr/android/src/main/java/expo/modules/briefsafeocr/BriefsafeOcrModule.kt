package expo.modules.briefsafeocr

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BriefsafeOcrModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BriefsafeOcr")

    AsyncFunction("recognize") { uri: String, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("ERR_NO_CONTEXT", "The app is not ready to read images yet.", null)
        return@AsyncFunction
      }
      val image = try {
        // Reads the file and applies its EXIF rotation.
        InputImage.fromFilePath(context, Uri.parse(uri))
      } catch (e: Exception) {
        promise.reject("ERR_IMAGE", e.message ?: "The photo could not be opened.", e)
        return@AsyncFunction
      }
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      recognizer.process(image)
        .addOnSuccessListener { result ->
          promise.resolve(result.text)
          recognizer.close()
        }
        .addOnFailureListener { e ->
          promise.reject("ERR_OCR", e.message ?: "Text recognition failed.", e)
          recognizer.close()
        }
    }
  }
}
