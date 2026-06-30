// ================= DOM ELEMENTS =================
const eyeToggle = document.getElementById("eyeToggle");
const opacitySlider = document.getElementById("opacitySlider");
const lulcLegend = document.getElementById("lulc-legend");
const lulcYear = document.getElementById("lulcYear");

// ================= MAP =================
var map = L.map("map").setView([22.5, 78.9], 5);

// ================= BASEMAPS =================
var baseMaps = {
    osm: L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"),
    cartoLight: L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"),
    cartoDark: L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"),
    esriLight: L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}"
    )
};

var activeBasemap = baseMaps.osm.addTo(map);

function changeBasemap(type) {
    map.removeLayer(activeBasemap);
    activeBasemap = baseMaps[type];
    map.addLayer(activeBasemap);
}

// ================= ICONS =================
var airportIcon = L.icon({
    iconUrl: "/static/icons/airport.png",
    iconSize: [28, 28],
    iconAnchor: [14, 28]
});

var minesIcon = L.icon({
    iconUrl: "/static/icons/mines.png",
    iconSize: [26, 26],
    iconAnchor: [13, 26]
});

// ================= AOI DRAW =================
var drawnItems = new L.FeatureGroup().addTo(map);

map.addControl(new L.Control.Draw({
    draw: {
        rectangle: true,
        polygon: true,
        circle: false,
        marker: false,
        polyline: false
    },
    edit: { featureGroup: drawnItems }
}));

let AOI_DATA = null;

map.on(L.Draw.Event.CREATED, e => {
    drawnItems.clearLayers();
    drawnItems.addLayer(e.layer);

    let b = e.layer.getBounds();
    AOI_DATA = {
        minLat: b.getSouth(),
        maxLat: b.getNorth(),
        minLon: b.getWest(),
        maxLon: b.getEast()
    };
});

// ================= VECTOR STYLES =================
function getVectorStyle(layer) {
    switch (layer) {
        case "Indian_River":
            return { color: "#1d4ed8", weight: 3 };
        case "Railway_merged":
            return { color: "#374151", weight: 2, dashArray: "5,5" };
        case "Petroleum_Product":
            return { color: "#dc2626", weight: 3 };
        case "Natural_Gas_Pipeline":
            return { color: "#16a34a", weight: 3 };
        default:
            return { color: "#000000", weight: 2 };
    }
}

// ================= VECTOR =================
function clipLayer(layer) {

    if (!AOI_DATA) {
        alert("Create AOI first");
        return;
    }

    fetch("/clip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ layer: layer, aoi: AOI_DATA })
    })
    .then(r => r.json())
    .then(g => {

        let geojson = JSON.parse(g);

        L.geoJSON(geojson, {
            pointToLayer: function (feature, latlng) {

                if (layer === "Airport")
                    return L.marker(latlng, { icon: airportIcon });

                if (layer === "Mines")
                    return L.marker(latlng, { icon: minesIcon });

                return L.marker(latlng);
            },
            style: function () {
                return getVectorStyle(layer);
            }
        }).addTo(map);
    });
}

// ================= RASTER =================


// ================= CONTROLS =================


function setOpacity(val) {
    if (window.rLayer)
        window.rLayer.setOpacity(val / 100);
}

// =====================================
// NASA FIRMS
// =====================================

function loadFIRMS() {

    if (!AOI_DATA) {
        alert("Create AOI first");
        return;
    }

    fetch("/firms", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            aoi: AOI_DATA
        })
    })
    .then(r => r.json())
    .then(data => {

        if (window.firmsLayer) {
            map.removeLayer(window.firmsLayer);
        }

        window.firmsLayer = L.geoJSON(data, {

            pointToLayer: function(feature, latlng) {

                return L.circleMarker(latlng, {
                    radius: 7,
                    color: "red",
                    weight: 1,
                    fillColor: "orange",
                    fillOpacity: 0.9
                });

            },

            onEachFeature: function(feature, layer) {

                layer.bindPopup(`
                    <b>Fire Detection</b><br>
                    Brightness: ${feature.properties.brightness}<br>
                    FRP: ${feature.properties.frp}<br>
                    Confidence: ${feature.properties.confidence}<br>
                    Date: ${feature.properties.date}<br>
                    Time: ${feature.properties.time}
                `);

            }

        }).addTo(map);

        if (data.features.length > 0) {

            map.fitBounds(
                window.firmsLayer.getBounds()
            );

            alert(
                data.features.length +
                " fire detections found."
            );

        } else {

            alert(
                "No active fires found in selected AOI."
            );

        }

    })
    .catch(err => {
        console.error(err);
        alert("Unable to load FIRMS data.");
    });

}
function forestChange() {

    if (!AOI_DATA) {
        alert("Create AOI first");
        return;
    }

    let year1 =
        document.getElementById("forestYear1").value;

    let year2 =
        document.getElementById("forestYear2").value;

    fetch("/forest_change", {

        method: "POST",

        headers: {
            "Content-Type": "application/json"
        },

        body: JSON.stringify({
            aoi: AOI_DATA,
            year1: year1,
            year2: year2
        })

    })

    .then(r => r.json())

    .then(data => {

        if (window.forestLayer)
            map.removeLayer(window.forestLayer);

        window.forestLayer = L.tileLayer(
            data.tile_url,
            {
                opacity: 0.85
            }
        ).addTo(map);

        document.getElementById(
            "forestLegend"
        ).style.display = "block";

        document.getElementById(
            "forestStats"
        ).innerHTML = `

        <br>
        <b>Stable Forest:</b>
        ${data.stable_ha.toFixed(2)} ha
        <br>

        <b>Forest Loss:</b>
        ${data.loss_ha.toFixed(2)} ha
        <br>

        <b>Forest Gain:</b>
        ${data.gain_ha.toFixed(2)} ha

        `;
    })

    .catch(err => {
        console.error(err);
        alert("Forest change calculation failed.");
    });
}