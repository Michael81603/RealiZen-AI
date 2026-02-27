from io import BytesIO
from PIL import Image, ImageDraw


def build_image_bytes(idea):
    image = Image.new("RGB", (1080, 1080), color=(248, 250, 252))
    draw = ImageDraw.Draw(image)
    draw.text((40, 40), f"RealiZen-AI Idea #{idea.id}", fill=(30, 41, 59))
    draw.text((40, 100), f"Domain: {idea.domain or 'N/A'}", fill=(30, 41, 59))
    draw.text((40, 160), idea.input_text[:500], fill=(30, 41, 59))

    buffer = BytesIO()
    image.save(buffer, format="PNG")
    buffer.seek(0)
    return buffer
