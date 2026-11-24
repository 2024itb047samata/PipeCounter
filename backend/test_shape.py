
from google import genai
from google.genai import types
from pathlib import Path
import mimetypes

client = genai.Client()

image_path = input("Enter the full path of your pipe image: ").strip().strip('"')

image_bytes = Path(image_path).read_bytes()
mime_type = mimetypes.guess_type(image_path)[0] or "image/jpeg"

response = client.models.generate_content(
    model="gemini-3.5-flash-lite",
    contents=[
        types.Part.from_bytes(
            data=image_bytes,
            mime_type=mime_type
        ),
        """
        Analyze this industrial pipe image.

        Identify the visible tubes by shape:
        1. Round
        2. Square
        3. Rectangular

        Return only JSON in this format:
        {
            "round": 0,
            "square": 0,
            "rectangular": 0,
            "uncertain": 0
        }

        Count only clearly distinguishable tubes.
        Do not guess obscured or ambiguous tubes.
        """
    ]
)

print("\\nSHAPE CLASSIFICATION RESULT:")
print(response.text)
