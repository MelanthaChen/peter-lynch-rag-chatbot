"""Command-line interface for the Lynch RAG chatbot.

    python cli.py "What is the most important organ in investing?"
    python cli.py            # interactive loop (Ctrl-C / 'exit' to quit)
"""
import sys

from rag_chain import answer_question


def show(question):
    result = answer_question(question)
    print(f"\nQ: {question}")
    print(f"\n{result['answer']}")
    print(f"\n[generator: {result['generator']} | "
          f"best dense score: {result['best_dense_score']:.3f}]")
    print("Sources:")
    for s in result["sources"]:
        print(f"  - [{s['label']}] {s['question']} (score {s['score']})")
    print()


def main():
    if len(sys.argv) > 1:
        show(" ".join(sys.argv[1:]))
        return
    print("Peter Lynch RAG chatbot — ask a question ('exit' to quit).")
    while True:
        try:
            q = input("\n> ").strip()
        except (EOFError, KeyboardInterrupt):
            break
        if q.lower() in ("exit", "quit"):
            break
        if q:
            show(q)


if __name__ == "__main__":
    main()
