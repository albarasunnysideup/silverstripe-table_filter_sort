/* Generates random rows - in real life your Silverstripe controller outputs these. */
(function () {
    const params = new URLSearchParams(window.location.search);
    const count = Math.min(Math.max(parseInt(params.get('i'), 10) || 300, 1), 100000);
    const htmlMode = params.get('nojson') === '1';
    document.querySelector('input[name="i"]').value = count;
    document.querySelector('input[name="nojson"]').checked = htmlMode;

    const colours = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet', 'Crazy Dots'];
    const sizes = ['Small', 'Medium', 'Large', 'X-Large', 'XX-Large'];
    const veg = [
        'Artichoke', 'Asparagus', 'Beetroot', 'Broccoli', 'Brussels sprouts', 'Cabbage', 'Carrot', 'Cauliflower',
        'Celeriac', 'Celery', 'Chard', 'Chilli', 'Courgette', 'Cucumber', 'Dill', 'Eggplant', 'Fennel', 'Garlic',
        'Habanero', 'Jalapeño', 'Kale', 'Kohlrabi', 'Kumara', 'Leek', 'Lettuce', 'Marrow', 'Mushroom', 'Okra', 'Onion',
        'Parsnip', 'Pea', 'Potato', 'Pumpkin', 'Radish', 'Rocket', 'Shallot', 'Spinach', 'New Zealand spinach',
        'Swede', 'Sweetcorn', 'Taro', 'Tomato', 'Turnip', 'Watercress', 'Yam',
    ];
    let seed = 42;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const pick = (list) => list[Math.floor(random() * list.length)];

    const rowRawData = {};
    for (let i = 0; i < count; i++) {
        const tags = new Set();
        const tagCount = Math.floor(random() * 4);
        while (tags.size < tagCount) tags.add(pick(veg));
        rowRawData[`tfs${i}`] = {
            SKU: i + 1,
            Type: 'Test Product',
            OriginalProducer: 'Sunny Side Up',
            Colour: pick(colours),
            Size: pick(sizes),
            Weight: Math.round(random() * 100) + 1,
            Price: Math.round(random() * 100000) / 100,
            Rating: Math.ceil(random() * 5),
            Tags: [...tags],
            InputValue: 'tba',
            SelectValue: pick(['yes', 'no', 'maybe']),
        };
    }

    const options = {
        mySelector: '.tfs-holder',
        filtersParentPageID: '', // set these to enable saving to the server
        favouritesParentPageID: '',
        keywordToFilterFieldArray: ['Colour'],
        dataDictionary: {
            OriginalProducer: { Label: 'Original Producer' },
        },
    };

    if (htmlMode) {
        // HTML mode: rows are already in the page (as your CMS would render them)
        const source = document.querySelector('script[type="text/x-tfs-template"]');
        const render = window.TableFilterSort.compileTemplate(source.textContent);
        const toArrays = (row) =>
            Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Array.isArray(v) ? v : [v]]));
        document.querySelector('table.tfs-table tbody').innerHTML = Object.entries(rowRawData)
            .map(([RowID, row]) => render({ RowID, ...toArrays(row) }))
            .join('');
        source.remove();
    } else {
        options.rowRawData = rowRawData;
    }

    // exactly the snippet v1 used - works before or after the library loads
    if (!Array.isArray(window.TableFilterSortVars)) {
        window.TableFilterSortVars = [];
    }
    window.TableFilterSortVars.push(options);

    document.addEventListener('tfs:render', (event) => {
        console.debug('tfs:render', event.detail.matchCount, 'matches');
    });
})();
