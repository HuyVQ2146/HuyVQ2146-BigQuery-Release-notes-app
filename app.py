import os
import re
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
import requests

app = Flask(__name__)

# Feed URL
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cached_data = None

def parse_xml_feed(xml_content):
    """
    Parses the BigQuery Release Notes Atom XML feed and splits it into structured items.
    """
    try:
        # Atom namespaces
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        # Parse XML
        root = ET.fromstring(xml_content)
        
        entries = []
        for entry_el in root.findall('atom:entry', ns):
            title = entry_el.find('atom:title', ns)
            date_str = title.text.strip() if title is not None else "Unknown Date"
            
            id_el = entry_el.find('atom:id', ns)
            entry_id = id_el.text.strip() if id_el is not None else ""
            
            updated_el = entry_el.find('atom:updated', ns)
            updated_time = updated_el.text.strip() if updated_el is not None else ""
            
            # Find alternative link
            link_el = entry_el.find("atom:link[@rel='alternate']", ns)
            link_href = link_el.attrib.get('href', '').strip() if link_el is not None else ""
            if not link_href:
                # Fallback to any link element
                link_el = entry_el.find("atom:link", ns)
                link_href = link_el.attrib.get('href', '').strip() if link_el is not None else ""
            
            content_el = entry_el.find('atom:content', ns)
            content_html = content_el.text if content_el is not None else ""
            
            # Split the HTML content by <h3> headers to segment individual updates within the entry
            # E.g., <h3>Feature</h3> <p>...</p> <h3>Issue</h3> <p>...</p>
            updates = []
            
            # Regex to match <h3>TYPE</h3> and the following content until the next <h3> or end of string
            pattern = r'<h3>(.*?)</h3>(.*?)(?=<h3>|$)'
            matches = re.findall(pattern, content_html, re.DOTALL | re.IGNORECASE)
            
            for match in matches:
                update_type = match[0].strip()
                desc_html = match[1].strip()
                
                # Strip HTML to get plain text for tweeting
                # Remove script/style tags if any
                clean_desc = re.sub(r'<script.*?>.*?</script>', '', desc_html, flags=re.DOTALL)
                clean_desc = re.sub(r'<style.*?>.*?</style>', '', clean_desc, flags=re.DOTALL)
                # Strip remaining HTML tags
                plain_text = re.sub(r'<[^<]+?>', '', clean_desc)
                # Decode entities and normalize whitespace
                plain_text = re.sub(r'\s+', ' ', plain_text).strip()
                
                updates.append({
                    "type": update_type,
                    "description_html": desc_html,
                    "description_text": plain_text
                })
                
            if not updates:
                # Fallback if no <h3> tags were found in the content
                plain_text = re.sub(r'<[^<]+?>', '', content_html)
                plain_text = re.sub(r'\s+', ' ', plain_text).strip()
                updates.append({
                    "type": "General",
                    "description_html": content_html,
                    "description_text": plain_text
                })
            
            entries.append({
                "date": date_str,
                "id": entry_id,
                "updated": updated_time,
                "link": link_href,
                "updates": updates
            })
            
        return entries
    except Exception as e:
        print(f"Error parsing XML feed: {e}")
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    global cached_data
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if cached_data is None or force_refresh:
        try:
            response = requests.get(FEED_URL, timeout=15)
            response.raise_for_status()
            cached_data = parse_xml_feed(response.content)
        except Exception as e:
            # If fetch fails but we have cached data, return the cached data with a warning
            if cached_data is not None:
                return jsonify({
                    "status": "warning",
                    "message": f"Failed to fetch live feed ({str(e)}). Displaying cached data.",
                    "data": cached_data
                })
            return jsonify({
                "status": "error",
                "message": f"Failed to fetch BigQuery release notes: {str(e)}"
            }), 500
            
    return jsonify({
        "status": "success",
        "data": cached_data
    })

if __name__ == '__main__':
    # Ensure port is open, default to 5000
    app.run(debug=True, host='127.0.0.1', port=5000)
