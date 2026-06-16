import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache to save API requests
cache = {
    "data": None
}

def clean_html_to_text(html_content):
    # Replace code elements with markdown style backticks for nice tweeting
    html_content = re.sub(r'<code>(.*?)</code>', r'`\1`', html_content)
    # Replace strong/b elements with markdown style bold
    html_content = re.sub(r'<strong>(.*?)</strong>', r'*\1*', html_content)
    html_content = re.sub(r'<b>(.*?)</b>', r'*\1*', html_content)
    # Strip remaining HTML tags
    text = re.sub(r'<[^>]+>', '', html_content)
    # Unescape HTML entities
    import html
    text = html.unescape(text)
    # Replace multiple spaces/newlines with single spaces/newlines
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r'\n+', '\n', text)
    return text.strip()

def fetch_and_parse_feed():
    try:
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AntigravityFeedReader/1.0'}
        )
        with urllib.request.urlopen(req) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        
        # Atom Namespace
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry in root.findall('atom:entry', ns):
            entry_id_elem = entry.find('atom:id', ns)
            entry_id = entry_id_elem.text if entry_id_elem is not None else ""
            
            title_elem = entry.find('atom:title', ns)
            title_date = title_elem.text if title_elem is not None else "Unknown Date"
            
            updated_elem = entry.find('atom:updated', ns)
            updated = updated_elem.text if updated_elem is not None else ""
            
            # Find alternate link
            link_url = ""
            for link in entry.findall('atom:link', ns):
                if link.get('rel') == 'alternate' or not link.get('rel'):
                    link_url = link.get('href')
                    break
            
            content_elem = entry.find('atom:content', ns)
            if content_elem is None or not content_elem.text:
                continue
                
            content_text = content_elem.text
            
            # Find all <h3>Category</h3> followed by content
            matches = re.findall(r'<h3>(.*?)</h3>(.*?)(?=<h3>|$)', content_text, re.DOTALL)
            
            if not matches:
                # Fallback if no h3 is found
                plain_text = clean_html_to_text(content_text)
                entries.append({
                    "id": f"{entry_id}_0",
                    "date": title_date,
                    "updated": updated,
                    "category": "Update",
                    "html": content_text,
                    "text": plain_text,
                    "link": link_url
                })
            else:
                for idx, (category, html_chunk) in enumerate(matches):
                    category_clean = category.strip()
                    html_chunk_clean = html_chunk.strip()
                    plain_text = clean_html_to_text(html_chunk_clean)
                    
                    entries.append({
                        "id": f"{entry_id}_{idx}",
                        "date": title_date,
                        "updated": updated,
                        "category": category_clean,
                        "html": html_chunk_clean,
                        "text": plain_text,
                        "link": link_url
                    })
                    
        return entries, None
    except Exception as e:
        import traceback
        print(traceback.format_exc())
        return None, str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if not force_refresh and cache["data"] is not None:
        return jsonify({"success": True, "data": cache["data"]})
        
    data, error = fetch_and_parse_feed()
    if error:
        return jsonify({"success": False, "error": error}), 500
        
    cache["data"] = data
    return jsonify({"success": True, "data": data})

if __name__ == '__main__':
    # Listen on localhost:5000
    app.run(debug=True, host='127.0.0.1', port=5000)
