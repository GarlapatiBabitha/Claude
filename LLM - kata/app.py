import requests
from bs4 import BeautifulSoup
import json
from datetime import datetime
from groq import Groq

client = Groq(api_key="")

def extract_article(url):
    try:
        response = requests.get(url)
        soup = BeautifulSoup(response.text, "html.parser")

        paragraphs = soup.find_all("p")
        article_text = " ".join([p.get_text() for p in paragraphs])

        return article_text[:4000]  
    except Exception as e:
        print(" Error extracting article:", e)
        return None

def clean_json(text):
    text = text.replace("```json", "").replace("```", "").strip()
    return text

def summarize_article(text):
    prompt = f"""
    Summarize the following news article in 4-5 lines.
    Also classify article type (sports, politics, financial, tech, etc.)

    Article:
    {text}

    Return ONLY valid JSON in this format:
    {{
      "summary": "...",
      "articleType": "..."
    }}
    """

    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}]
    )

    raw_output = response.choices[0].message.content
    return clean_json(raw_output)

def create_json(summary_output):
    try:
        data = json.loads(summary_output)

        final_data = {
            "date": datetime.now().strftime("%d %B %Y"),
            "summary": data.get("summary", ""),
            "articleType": data.get("articleType", "")
        }

        return final_data
    except Exception as e:
        print(" Error parsing JSON:", e)
        return None

def save_json(data):
    try:
        try:
            with open("data.json", "r") as f:
                existing = json.load(f)
        except:
            existing = []

        existing.append(data)

        with open("data.json", "w") as f:
            json.dump(existing, f, indent=4)

    except Exception as e:
        print(" Error saving JSON:", e)


def load_json():
    try:
        with open("data.json", "r") as f:
            return json.load(f)
    except:
        return []


def ask_questions(question, data):
    prompt = f"""
    Answer the question based ONLY on the following JSON data:

    {json.dumps(data, indent=2)}

    Question: {question}
    """

    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}]
    )

    return response.choices[0].message.content.strip()


def main():
    print("\n===== NEWS SUMMARIZER =====")
    print("1. Summarize News Article")
    print("2. Ask Questions from Stored Data")

    choice = input("Enter choice (1 or 2): ")

    if choice == "1":
        url = input("Enter news URL: ")

        article = extract_article(url)

        if not article:
            print(" Failed to extract article.")
            return

        print("\n Generating summary...")

        summary_output = summarize_article(article)
        data = create_json(summary_output)

        if data:
            save_json(data)
            print("\n Saved Data:")
            print(json.dumps(data, indent=2))
        else:
            print(" Failed to process summary.")

    elif choice == "2":
        data = load_json()

        if not data:
            print(" No data found. Please summarize articles first.")
            return

        question = input("Ask your question: ")
        answer = ask_questions(question, data)

        print("\n Answer:")
        print(answer)

    else:
        print(" Invalid choice")


if __name__ == "__main__":
    main()