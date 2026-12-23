# How KhetFlow grades and measures produce

## 1. The KhetFlow grader

Every piece gets two opinions:

1. **The AI scanner** (Qwen on Groq) finds each piece in the photo and gives it Grade B, C or Reject.
2. **The KhetFlow grader** cuts each piece out of the sharp original photo and decides good or bad.

If they agree, the grade stands. If they disagree, the **lower grade** is used and the farmer is asked to look. A second opinion can never raise a grade. If the AI scanner is busy, the farmer can use the KhetFlow grader alone, one piece at a time.

The grader is built from two open vision models (DINOv2-small and MobileNetV4-small) that turn a piece into 4,160 numbers. KhetFlow's own learned weights turn those numbers into a decision. For each crop, a crop expert and a general grader decide together. It runs on our own server function, with no outside service.

It answers only for crops that it has learned. On crops it was never taught, it did no better than a coin toss (53%), so for those it says "untaught" and never guesses.

### Results

Tested on 6,037 pictures of 2,705 photos. The exam pictures come from days, farms or potatoes that were not in the learning photos.

| Crop | Right | Sure about | Right when sure |
|---|---|---|---|
| Tomato | 93.9% | 69% | 99.2% |
| Lime | 93.5% | 80% | 99.8% |
| Banana | 94.2% | 72% | 99.5% |
| Potato | 90.7% | 81% | 95.6% |
| Apple | 86.3% | 61% | 95.5% |
| **All pictures** | **91.7%** | **71%** | **98.2%** |

The crop rows use the middle distance. "All pictures" also includes near and far versions. "Right" gives good and bad pieces the same weight.

### What these numbers do not say

- They are for **good or bad**, not for B against C against Reject. The AI scanner makes that split, and its accuracy has not been measured on enough photos.
- They come from open photo sets, not from farms in Assam. Real use can be lower.
- The potato photos are small pictures from a sorting line in Europe.
- **Onion is not learned yet.** No onion photo set with a clear licence and labels was found.
- A photo cannot show rot inside a piece that looks fine.

### Why the exam is strict

The potato set has 2,851 copies among its 4,145 pictures. With copies in the exam, the same method scored 97 to 99%. Without them it scored about 90%. The fruit photos were often taken with good pieces on one day and bad ones on another, so a model can learn the table and not the fruit. Copies are removed, and photos of one day, farm or piece are never split between learning and exam.

## 2. Teaching a new crop

Admin portal, **Teach the grader**: add photos, tap the good and bad pieces, and press **Teach and test it**. It needs 25 good and 25 bad pieces. In our tests with 50 of each, a new crop reached between 74% (tomato) and 96% (banana) on unseen days and farms, so more photos from more places are better. A crop goes live only if it is right at least 90% of the time when sure, on pieces kept out of learning, and if there are enough different pieces.

To rebuild the built-in grader from a list of photos, use `scripts/train-grader.mjs`.

## 3. Measuring a heap

The farmer stands a stick of known length beside the heap and takes two photos, a quarter turn apart. Dragging dots onto the outline gives the shape. A model of the phone camera removes the effect of near and far parts, and the slices are added up into a volume. A bucket test gives the real kilograms per litre.

On 400 **simulated** heaps with shaky hands and a badly placed stick, the volume was typically 6% off, and 9 of 10 were within 16%. The old length x width x height guess was typically 18% off, and 9 of 10 were within 51%. It has not been tested on real heaps yet. The app lists the lower end of the range and asks the farmer to weigh before delivery.

Grades are sampled by zone. The inside of a heap holds about half of it, so inside photos count for half. The app asks for more photos until the result is fair.

## 4. Credits

| Used for | Source | Licence |
|---|---|---|
| Potato photos | Štursa, Doležel, Ksiažek, *Potatoes Dataset*, [Zenodo 17494608](https://zenodo.org/records/17494608) | CC BY 4.0 |
| Tomato photos | *Tomato Fruit Disease Dataset*, [tomatica on Hugging Face](https://huggingface.co/datasets/tomatica/tomato-fruit-disease) | CC BY 4.0 |
| Apple, banana and lime photos | *Fruit Quality, Good vs Bad*, [Zenodo 17609211](https://zenodo.org/records/17609211), from FruitNet by Meshram and Patil | CC BY 4.0 |
| Vision model | [DINOv2-small](https://huggingface.co/facebook/dinov2-small), Meta. Weights stored as 8-bit numbers | Apache 2.0 |
| Vision model | [MobileNetV4-small](https://huggingface.co/timm/mobilenetv4_conv_small.e2400_r224_in1k), timm. Inner layers added as outputs | Apache 2.0 |

The pictures in `tests/fixtures` are cut from the first three sets.
