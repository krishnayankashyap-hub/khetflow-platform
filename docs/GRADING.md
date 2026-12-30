# How KhetFlow grades and measures produce

## 1. What the farmer does

1. Presses **AI Scan**, chooses the crop and says how many kilos go into one sack.
2. Sees the AI grades. They are locked. If the AI named the wrong crop, the farmer picks the right one and the AI grades again.
3. Checks every sack with the Heap Pass, described at the end.
4. Lists the heap with Price Discovery. The grade stays locked there too.

If the AI cannot grade a photo, the farmer takes a closer one. Nothing can be listed by hand or by voice without a scan. The photo of single pieces is a demo that an admin turns on in the System page. It shows how many pieces there are and the grade of each, then a price by the kilo, without sacks. Its listings are marked as demo.

The lock is in the farmer app. The database does not check it yet, so it stops mistakes, not a determined cheat.

It is free for farmers and works without any outside service.

## 2. How a photo is read

1. **Finding and counting.** An open model (D-FINE) runs on our own server. It looks at the whole photo, and for piles also at four overlapping quarters. Double counts, other crops and background are removed (`api/_lib/finder.js`).
2. **Good or bad.** The KhetFlow grader checks up to 24 of the clearest pieces, for the crops it has learned (`api/_lib/quality.js`).
3. **A bonus opinion.** One numbered sheet of cut-out pieces goes to an outside AI, for crops that are not learned yet and to tell damaged from rotten. If it is busy or over its free limit, learned crops are graded as usual, and other crops cannot be graded until later. It must answer in letters only, and gets no example answer, because it copied the example instead of looking. On a mixed sheet of 7 sprouted and 8 healthy onions it found 5 and 4 of the sprouted ones in two tries, and all healthy ones were right. So a small sprout can still be missed.

When the grader is not sure, it uses its best guess. In a heap, only sure answers count when there are enough of them. If a sure grader and the outside AI disagree, the lower grade is used.

### Counting results

- On 30 photos counted by hand, 27 were exactly right. The rules were tuned on 11 of them.
- On 8 fresh photos, 5 were good by eye. It struggled with green tomatoes among leaves, bunched carrots, and another vegetable lying in the same pile.
- For a pile, the count is of visible pieces only. The weight comes from the number of sacks, never from the photo.

## 3. The KhetFlow grader

The grader is built from two open vision models (DINOv2-small and MobileNetV4-small) that turn a piece into 4,160 numbers. KhetFlow's own learned weights turn those numbers into a decision. For each crop, a crop expert and a general grader decide together. Onions, tomatoes and potatoes have newer experts, see below.

It answers only for crops that it has learned. On crops it was never taught, it was often wrong, so for those it never guesses.

### Results

Tested on 6,264 pictures of 2,932 pieces. The exam pictures come from days, farms or potatoes that were not in the learning photos.

| Crop | Right | Sure about | Right when sure |
|---|---|---|---|
| Onion | 95.6% | 64% | 99.6% |
| Tomato | 95.3% | 72% | 100% |
| Banana | 94.3% | 73% | 99.5% |
| Lime | 93.0% | 79% | 99.6% |
| Potato | 91.4% | 82% | 95.0% |
| Apple | 85.4% | 61% | 94.2% |
| **All pictures** | **92.3%** | **72%** | **98.3%** |

The crop rows use the middle distance. "All pictures" also includes near and far versions. "Right" gives good and bad pieces the same weight.

### What these numbers do not say

- They are for **good or bad**. For onions it also tells sprouted from rotten: right on 31 of 32 onions from photos it had not seen. For other crops that is left to the outside AI, and without it a bad piece is shown as Grade C.
- They come from open photo sets, not from farms in Assam. Real use can be lower.
- The potato photos are small pictures from a sorting line in Europe.
- The onion exam in this table is small: 194 good and 33 bad onions from 56 photos, labelled by eye. See `GRADING-PHOTOS.md`. It was too kind, as the next part shows.
- On crops it was never taught it is still unreliable, so it does not judge them.
- A photo cannot show rot inside a piece that looks fine.

### The second onion expert

The first onion expert learned from only 33 bad onions, most of them sprouted. On 1,006 photos from markets in Pune, it passed most onions with rot or black mould. So a second expert was trained on those photos. If either of them is alarmed, the onion is bad (`together` in `api/_lib/quality.js`). The more worried one decides, also about how sure the grader is: on 30 December 2026 the second expert, which does not know sprouts, calmed the first one down about a sprouted onion, and no second opinion was asked for. That was a mistake and is corrected. One single expert for everything was worse: it forgot the sprouted ones (94% to 67%).

| Exam, on photos that were not in the lessons | First expert | Both together |
|---|---|---|
| Bad onions from Pune (1,960) | 39.0% found | 96.4% found |
| Healthy onions from Pune (2,306) | 94.3% right | 93.9% right |
| Bad onions placed inside healthy piles | 28% found | 90% found |
| Onions by other photographers, healthy | | 94.8% right |
| Onions by other photographers, bad | 84.8% found | 84.8% found |

All Pune onions together: 4,055 of 4,266 right (95.1%).

Limits: 1 in 10 bad onions inside a pile is still missed. The exam cloths were never in the lessons, but some of the same onions seem to have been photographed on more than one cloth, so the result can be a little too kind. About 1 in 100 cut-out pieces is not an onion. Only 12 pieces are checked in each Heap Pass photo. No photo in these lessons comes from a farm in Assam.

### The newest experts for onion, tomato and potato

The first lessons came from few places. On photos from new places the grader took brown and red potatoes for damaged ones, and missed many shrivelled tomatoes and sprouted onions. On 30 December 2026 three new experts were trained, on old and new open photos together, each piece also closer, farther, blurred, in other light and (for onion and tomato) in front of other backgrounds.

- `new:potato` and `new:tomato` count double (`withNewest` in `api/_lib/quality.js`).
- `also:onion:heap` is one more voice for onions. The most worried expert decides (`together`).
- They judge only pieces of 120 pixels or more in the photo (`CLEAR`). Their lessons have hardly any smaller ones, and on the small pieces of far market heaps they called healthy tomatoes and onions bad. There the older experts decide alone, as before.

Exam on photos that were not in the lessons, KhetFlow's own grader without the second opinion:

| Crop | Healthy, right before | Healthy, right now | Bad, found before | Bad, found now |
|---|---|---|---|---|
| Onion | 179 of 184 | 178 of 184 | 157 of 264 | 228 of 264 |
| Tomato | 290 of 307 | 296 of 307 | 152 of 201 | 175 of 201 |
| Potato | 28 of 81 | 65 of 81 | 55 of 68 | 51 of 68 |

Part of these are 93 healthy pieces from markets in Assam: 86 right before, 86 now. On old lesson photos, 47 instead of 48 of 50 bad tomatoes and 39 instead of 44 of 65 damaged potatoes are found, and 61 instead of 65 of 65 healthy potatoes are right. For onions nothing changed there.

Whole heaps through the real Heap Pass step (73 photos), share of the checked pieces that is called healthy:

| Heaps | Before | Now |
|---|---|---|
| Healthy: Assam markets (6), Pune onions (10), tomato groups (8), Bangladesh potatoes (8) | 90% | 94% |
| Old onions, sprouted and mouldy (15) | 45% | 21% |
| Bad onions from Pune (10) | 1% | 1% |
| Tomato groups with bad ones (8) | 81% | 12% |
| Sprouted potatoes (8) | 32% | 46% |

Limits:

- Sprouted potatoes are found a little less often than before.
- The rule about 120 pixels was added after the exam had shown the mistake in the Assam photos. The heap test was run after that, once. Its tomato groups come from the same photo set as some of the lessons, so that line is too kind.
- Some potatoes from Bangladesh were photographed on more than one table. In some photo sets the same piece is seen several times.
- No lesson comes from a farm in Assam.
- New experts for apple, banana and lime did not pass their exams and are not used. The lime grader still misses scars on the skin: it found 5 of 91 scarred limes.

### Closed sacks

The finder often took a closed sack for one big onion or potato. Such photos got a grade, and could even be sold as Grade B. Now a small extra check (`sack` in the learned weights, the same for every crop) knows closed sacks: jute, plastic, paper and nets. A sack gets no grade. If a photo shows mostly sacks and fewer than 5 clear pieces, the farmer is asked to open the sack and go closer.

It learned from 190 pieces of 33 photos of sacks, and 627 pieces of visible produce, among them rotten fruit. 110 of those are practice pictures, put together from sack cloth and a heap, because free photos of open sacks are rare.

| Exam, on photos that were not in the lessons, with the rule of a real sale (5 clear pieces) | Before | Now |
|---|---|---|
| Closed sacks that were accepted (7 photos) | 4 | 0 |
| Open sacks accepted (8 views from 2 photos) | 4 | 4 |
| Open jute sacks accepted (5 views of 1 photo, seen once before the last training) | 2 | 2 |
| Heaps and piles accepted (13 photos, 10 of them from Assam) | 13 | 13 |
| Rotten apples and bananas taken for a sack (115) | | 0 |

Limits: the exam is small. Open sacks that are far away are still refused, as before, because their pieces are too small. A closed net with large pieces close up can look like open produce. The check cannot know what lies under the pieces that can be seen.

### A first look at photos from Assam

On 30 December 2026, the grader was tested on 163 pieces from 14 free photos taken in Assam, most of them at Beltola market in Guwahati, labelled by eye before any grade was seen. The first expert alone got 153 of 160 healthy pieces right. With the second onion expert it is 150 of 160: 17 instead of 20 of 20 onions, all from one photo with a strong colour filter. Only 3 bad pieces were found, all recognised, which is far too few to say anything about rot. These are market photos, not farm photos.

### On real market photos

The learning photos show healthy tomatoes with their green stem, and small clean potatoes. On market photos, the first version called the stem scar of picked tomatoes and the dust on potatoes "damaged". 149 healthy pieces from three market photos (two of tomatoes, one of potatoes) were added to the lessons. On 77 healthy pieces from four other photos, sure mistakes fell from 4 to 0.

The potato lessons had no sprouted potatoes, so the grader missed them. After learning from one sprouted potato, it called all 4 in another photo damaged (before: 1 of 4), with no more mistakes on healthy ones. Both photos are now part of the lessons. These are small numbers, so more real photos are needed.

### Why the exam is strict

The potato set has 2,851 copies among its 4,145 pictures. With copies in the exam, the same method scored 97 to 99%. Without them it scored about 90%. The fruit photos were often taken with good pieces on one day and bad ones on another, so a model can learn the table and not the fruit. Copies are removed, and photos of one day, farm or piece are never split between learning and exam.

## 4. Teaching a new crop

Admin portal, **Teach the grader**: add photos, tap the good and bad pieces, and press **Teach and test it**. It needs 25 good and 25 bad pieces. In our tests with 50 of each, a new crop reached between 74% (tomato) and 96% (banana) on unseen days and farms, so more photos from more places are better. A crop goes live only if it is right at least 90% of the time when sure, on pieces kept out of learning, and if there are enough different pieces.

To rebuild the built-in grader from a list of photos, use `scripts/train-grader.mjs`.

## 5. Credits

| Used for | Source | Licence |
|---|---|---|
| Potato photos | Štursa, Doležel, Ksiažek, *Potatoes Dataset*, [Zenodo 17494608](https://zenodo.org/records/17494608) | CC BY 4.0 |
| Tomato photos | *Tomato Fruit Disease Dataset*, [tomatica on Hugging Face](https://huggingface.co/datasets/tomatica/tomato-fruit-disease) | CC BY 4.0 |
| Newest potato expert | *Hybrid Potato Tuber Dataset*, [Zenodo 20616991](https://zenodo.org/records/20616991), 480 photos; *Vegetable Image Dataset for Classification Models: A Bangladeshi Perspective*, [Mendeley Data b9rvg4f2st](https://data.mendeley.com/datasets/b9rvg4f2st/4) | CC BY 4.0 |
| Newest tomato expert | Khatun and others, *An extensive real-world in field tomato image dataset*, [through AgML on Hugging Face](https://huggingface.co/datasets/Project-AgML/tomato_quality_classification); *Spoiled and fresh fruit inspection dataset*, [Mendeley Data 6ps7gtp2wg](https://data.mendeley.com/datasets/6ps7gtp2wg/1); the Bangladeshi vegetable set and the tomato set of this table | CC BY 4.0 |
| Third onion expert | Anas Kadiri, *onion disease*, [Roboflow Universe](https://universe.roboflow.com/anas-kadiri-ffnxr/onion-disease); onions from Zenodo 20254934 | CC BY 4.0 |
| Market tomatoes and potatoes | *India, Koyambedu Market, Tomatoes 02* and *06* (McKay Savage), *Patates.jpg*, *Potato with sprouts.jpg* (ZooFari) and *Sprouted potatoes of salem.jpg* (Thamizhpparithi Maari), Wikimedia Commons | CC BY 2.0, public domain, CC BY-SA 4.0 |
| Onion photos | 54 photos, listed in [GRADING-PHOTOS.md](GRADING-PHOTOS.md) | Creative Commons |
| Second onion expert | 1,040 of the 16,300 photos in Kulkarni, Pawale, Suryawanshi, *Image Dataset of Red and White Onion Bulbs and Leaves*, [Zenodo 20254934](https://zenodo.org/records/20254934) | CC BY 4.0 |
| Closed sacks and produce for the sack check | 71 photos, listed in [GRADING-PHOTOS.md](GRADING-PHOTOS.md) | Creative Commons, public domain |
| Apple, banana and lime photos | *Fruit Quality, Good vs Bad*, [Zenodo 17609211](https://zenodo.org/records/17609211), from FruitNet by Meshram and Patil | CC BY 4.0 |
| Counting model | [D-FINE large, Objects365](https://huggingface.co/onnx-community/dfine_l_obj365-ONNX), from [ustc-community](https://huggingface.co/ustc-community/dfine-large-obj365). Weights stored as 8-bit numbers | Apache 2.0 |
| Vision model | [DINOv2-small](https://huggingface.co/facebook/dinov2-small), Meta. Weights stored as 8-bit numbers | Apache 2.0 |
| Vision model | [MobileNetV4-small](https://huggingface.co/timm/mobilenetv4_conv_small.e2400_r224_in1k), timm. Inner layers added as outputs | Apache 2.0 |

The small pictures in `tests/fixtures` are cut from the first three sets. `potato-red.jpg`, `potato-brown.jpg` and `potato-red-sprouted.jpg` are from the Hybrid Potato Tuber Dataset, `tomato-hole.jpg` and `tomato-shrivelled.jpg` from the set of Khatun and others, `onion-heap-sprouted.jpg` from *onion disease*. `onion-mould.jpg` is from the second onion set. `sack-closed.jpg` (Aloo in Plastic Sack, Kolkata, Biswarup Ganguly, CC BY 3.0) and `sack-open.jpg` (Cochabamba, Wochenmarkt feria2, kiki-bolivien, CC BY-SA 2.0) are from Wikimedia Commons, resized. `potato-pile.jpg` (Patates.jpg) and `potato-sprouted.jpg` (Potato with sprouts.jpg) are public domain photos from Wikimedia Commons.

## Heap Pass

The only way to sell. The code is in `shared/heapPass.js` (maths), `api/_lib/heap.js` (server) and `HeapPass.jsx` (screens).

1. The produce of one sack lies on the ground. The farmer walks around it for 8 seconds, and the phone keeps the sharpest picture of each of 3 parts.
2. The farmer takes a photo when the sack is one third, two thirds and completely full. If the first one differs from the ground by more than 15 points, or if more than 5% are rejects, the server asks for 5 photos instead of 3.
3. The same again for the next sack. The ground and the filling count the same for each sack.
4. The report is the average of all sacks, with a margin that grows when few pieces were seen or the sacks differ. It also shows each sack, the best and the weakest one.

The result stays on the server, the same photo cannot be sent twice, sacks that were done again are counted and shown, and the database refuses a listing that is heavier than the report or uses the same heap twice.
Limits: it is an estimate from photos, it cannot see rot inside a piece, the weight is sacks times the weight that the farmer typed, and a farmer could still hold the camera over other produce.
