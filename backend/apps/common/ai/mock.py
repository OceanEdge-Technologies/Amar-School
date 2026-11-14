"""Deterministic zero-cost Bangla mock AI provider for local testing and dev."""

import logging
from typing import Optional

from .interface import (
    BaseAIProvider,
    NoteAnalysisResult,
    QuestionGenerationResult,
    QuestionItem,
)

logger = logging.getLogger(__name__)


class DeterministicBanglaMockAIProvider(BaseAIProvider):
    """Generates realistic, deterministic Bangla academic questions and note analysis."""

    def __init__(self, simulate_failure: bool = False):
        self.simulate_failure = simulate_failure

    def generate_questions(
        self,
        topic: str,
        class_level: str,
        count: int = 5,
        difficulty: str = "medium",
    ) -> QuestionGenerationResult:
        if self.simulate_failure:
            return QuestionGenerationResult(
                success=False,
                topic=topic,
                class_level=class_level,
                provider="mock",
                error_message="Simulated AI provider API timeout or quota exhaustion.",
            )

        # Deterministic sample questions tailored for Bangladesh curriculum
        catalog = [
            QuestionItem(
                id=1,
                question_text=f"'{topic}' সম্পর্কিত নিচের কোন তথ্যটি সঠিক?",
                options=[
                    f"{topic} একটি মৌলিক শিক্ষণীয় ধারণা।",
                    f"{topic} কেবল উচ্চমাধ্যমিক স্তরের জন্য প্রযোজ্য।",
                    f"{topic} এর কোনো বাস্তবিক প্রয়োগ নেই।",
                    "উপরের কোনোটিই নয়।",
                ],
                correct_option_index=0,
                explanation=f"{topic} প্রাথমিক ও মাধ্যমিক পাঠ্যসূচির একটি প্রধান মৌলিক অধ্যায়।",
                difficulty=difficulty,
            ),
            QuestionItem(
                id=2,
                question_text=f"{class_level} স্তরে '{topic}' এর মূল উদ্দেশ্য কী?",
                options=[
                    "তাত্ত্বিক জ্ঞান ও ব্যবহারিক দক্ষতার সমন্বয় সাধন।",
                    "কেবলমাত্র সংজ্ঞা মুখস্থ করা।",
                    "পরীক্ষায় নম্বর না দেওয়া।",
                    "ঐতিহাসিক তারিখ মুখস্থ রাখা।",
                ],
                correct_option_index=0,
                explanation="শিক্ষাক্রম অনুযায়ী তাত্ত্বিক ও ব্যবহারিক দক্ষতার ভারসাম্য নিশ্চিত করা মূল লক্ষ্য।",
                difficulty=difficulty,
            ),
            QuestionItem(
                id=3,
                question_text=f"বাস্তব জীবনে '{topic}' কীভাবে সহায়ক ভূমিকা পালন করে?",
                options=[
                    "সমস্যা সমাধান ও যৌক্তিক বিশ্লেষণে সাহায্য করে।",
                    "অন্য কোনো বিষয়ে প্রভাব ফেলে না।",
                    "কেবল তত্ত্বীয় আলোচনার মধ্যে সীমাবদ্ধ।",
                    "উপরের সবকটি।",
                ],
                correct_option_index=0,
                explanation="বিষয়টির অনুধাবন বাস্তব জীবনের সিদ্ধান্ত গ্রহণ ও সমস্যা সমাধানের দক্ষতা বৃদ্ধি করে।",
                difficulty=difficulty,
            ),
            QuestionItem(
                id=4,
                question_text=f"'{topic}' অধ্যয়নে সাধারণ ভুল কোনটি?",
                options=[
                    "মূল সূত্র ও কার্যকারণ না বুঝে অন্ধভাবে মুখস্থ করা।",
                    "নিয়মিত অনুশীলন করা।",
                    "শিক্ষকের নির্দেশনা অনুসরণ করা।",
                    "সহায়ক পাঠ্যবই অধ্যয়ন করা।",
                ],
                correct_option_index=0,
                explanation="যৌক্তিক ব্যাখ্যা ব্যতিরেকে অন্ধ অনুকরণ শিক্ষার্থীদের শেখার গভীরতাকে ব্যাহত করে।",
                difficulty=difficulty,
            ),
            QuestionItem(
                id=5,
                question_text=f"'{topic}' বিষয়ক মূল সিদ্ধান্ত গ্রহণে কোন ধাপটি সর্বাগ্রে প্রযোজ্য?",
                options=[
                    "তথ্য ও উপাত্ত পর্যালোচনা।",
                    "সরাসরি সিদ্ধান্তে পৌঁছানো।",
                    "উপাত্ত বর্জন করা।",
                    "অনুমাননির্ভর যুক্তি প্রদান।",
                ],
                correct_option_index=0,
                explanation="যেকোনো বিশ্লেষণধর্মী পাঠে উপাত্ত পর্যালোচনা প্রথম ও অপরিহার্য ধাপ।",
                difficulty=difficulty,
            ),
        ]

        selected = catalog[:count]
        logger.info(
            "[MOCK AI] Generated %d Bangla questions for '%s' (%s)",
            len(selected),
            topic,
            class_level,
        )

        return QuestionGenerationResult(
            success=True,
            topic=topic,
            class_level=class_level,
            questions=selected,
            provider="mock",
        )

    def analyze_note(
        self,
        note_text: str,
        subject: Optional[str] = None,
    ) -> NoteAnalysisResult:
        if self.simulate_failure:
            return NoteAnalysisResult(
                success=False,
                summary="",
                provider="mock",
                error_message="Simulated AI provider API timeout.",
            )

        snippet = note_text[:120].strip() if note_text else "প্রদত্ত পাঠ্য"
        summary = (
            f"আলোচ্য নোটে '{snippet}...' সম্পর্কিত গুরুত্বপূর্ণ তাত্ত্বিক ও ব্যবহারিক দিকসমূহ "
            f"উপস্থাপন করা হয়েছে। শিক্ষার্থীরা এর মাধ্যমে বিষয়ের প্রধান স্তম্ভগুলো সহজে অনুধাবন করতে পারবে।"
        )
        key_concepts = [
            "মূল ধারণার সংজ্ঞায়ন ও পরিধি",
            "বাস্তব প্রয়োগ ও উদাহরণ",
            "পরীক্ষা প্রস্তুতিমূলক গুরুত্বপূর্ণ দিকনির্দেশনা",
        ]
        suggested_questions = [
            "এই অধ্যায়ের মূল প্রতিপাদ্য বিষয়টি সংক্ষেপে ব্যাখ্যা কর।",
            "বাস্তব জীবনের পরিপ্রেক্ষিতে এর তাৎপর্য বিশ্লেষণ কর।",
        ]

        logger.info("[MOCK AI] Analyzed lesson note (%d chars)", len(note_text))

        return NoteAnalysisResult(
            success=True,
            summary=summary,
            key_concepts=key_concepts,
            suggested_questions=suggested_questions,
            provider="mock",
        )
