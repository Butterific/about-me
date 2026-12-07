fetch('/name')
    .then(res => res.json())
    .then(data => {
      document.getElementById('name').textContent = data.name;
    });