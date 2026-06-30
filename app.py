from flask import Flask, render_template, request, jsonify
from sqlalchemy import create_engine
import geopandas as gpd
import ee
import requests
import pandas as pd
from io import StringIO

app = Flask(__name__)

FIRMS_API_KEY = "ef22e29b14a298858c5f7a8208ca856e"



engine = create_engine(
    "postgresql://postgres:Sahuji%4009@localhost/Aravind"
)

ALLOWED_LAYERS = {
    "Airport": "Airport",
    "Mines": "mines",
    "Railway_merged": "railway_merged",
    "Indian_River": "indian_river",
    "Heritage_Sites": "heritage_sites",
    "Petroleum_Product": "petrolium_product",
    "Natural_Gas_Pipeline": "natural_gas_pipeline"
}


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/clip", methods=["POST"])
def clip_layer():

    data = request.json
    layer = data["layer"]
    aoi = data["aoi"]

    table = ALLOWED_LAYERS[layer]

    query = f"""
        SELECT *, ST_Intersection(
            geom,
            ST_MakeEnvelope(
                {aoi['minLon']}, {aoi['minLat']},
                {aoi['maxLon']}, {aoi['maxLat']}, 4326)
        ) AS clipped_geom
        FROM "{table}"
        WHERE ST_Intersects(
            geom,
            ST_MakeEnvelope(
                {aoi['minLon']}, {aoi['minLat']},
                {aoi['maxLon']}, {aoi['maxLat']}, 4326)
        );
    """

    gdf = gpd.GeoDataFrame.from_postgis(
        query,
        engine,
        geom_col="clipped_geom"
    )

    return jsonify(gdf.to_json())


# ==========================
# NASA FIRMS
# ==========================
@app.route("/firms", methods=["POST"])
def firms():

    aoi = request.json["aoi"]

    min_lon = aoi["minLon"]
    min_lat = aoi["minLat"]
    max_lon = aoi["maxLon"]
    max_lat = aoi["maxLat"]

    url = (
        f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/"
        f"{FIRMS_API_KEY}/VIIRS_SNPP_NRT/"
        f"{min_lon},{min_lat},{max_lon},{max_lat}/5"
    )

    response = requests.get(url)

    if response.status_code != 200:
        return jsonify({
            "type": "FeatureCollection",
            "features": []
        })

    try:
        df = pd.read_csv(StringIO(response.text))
    except Exception:
        return jsonify({
            "type": "FeatureCollection",
            "features": []
        })

    features = []

    if not df.empty:

        for _, row in df.iterrows():

            features.append({
                "type": "Feature",
                "geometry": {
                    "type": "Point",
                    "coordinates": [
                        float(row["longitude"]),
                        float(row["latitude"])
                    ]
                },
                "properties": {
                    "brightness": row.get("bright_ti4", ""),
                    "frp": row.get("frp", ""),
                    "confidence": row.get("confidence", ""),
                    "date": row.get("acq_date", ""),
                    "time": row.get("acq_time", "")
                }
            })

    return jsonify({
        "type": "FeatureCollection",
        "features": features
    })


if __name__ == "__main__":
    app.run(debug=True)