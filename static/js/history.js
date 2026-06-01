document.addEventListener('DOMContentLoaded', () => {
    const searchInput = document.getElementById('searchInput');
    const methodologyFilter = document.getElementById('methodologyFilter');
    const sortBtn = document.getElementById('sortBtn');
    const cardsGrid = document.getElementById('cardsGrid');
    
    if (!cardsGrid) return; // Exit if empty state is showing

    let isNewestFirst = true;
    
    // Search functionality
    searchInput.addEventListener('input', filterCards);
    
    // Methodology filter functionality
    methodologyFilter.addEventListener('change', filterCards);
    
    // Sort functionality
    sortBtn.addEventListener('click', () => {
        isNewestFirst = !isNewestFirst;
        sortBtn.textContent = isNewestFirst ? 'Newest First ↑' : 'Oldest First ↓';
        sortCards();
    });

    function filterCards() {
        const searchTerm = searchInput.value.toLowerCase();
        const selectedMethod = methodologyFilter.value;
        const cards = document.querySelectorAll('.history-card');

        cards.forEach(card => {
            const originalText = card.querySelector('.original-text').textContent.toLowerCase();
            const improvedText = card.querySelector('.improved-text').textContent.toLowerCase();
            const roleText = card.querySelector('.role-tag').textContent.toLowerCase();
            const method = card.getAttribute('data-methodology');
            
            const matchesSearch = originalText.includes(searchTerm) || 
                                improvedText.includes(searchTerm) || 
                                roleText.includes(searchTerm);
            const matchesMethod = selectedMethod === 'all' || method === selectedMethod;

            if (matchesSearch && matchesMethod) {
                card.style.display = 'flex';
            } else {
                card.style.display = 'none';
            }
        });
    }

    function sortCards() {
        const cardsArray = Array.from(document.querySelectorAll('.history-card'));
        
        cardsArray.sort((a, b) => {
            const dateA = new Date(a.getAttribute('data-date')).getTime();
            const dateB = new Date(b.getAttribute('data-date')).getTime();
            
            return isNewestFirst ? dateB - dateA : dateA - dateB;
        });
        
        // Re-append to grid in new order (DOM automatically moves existing nodes)
        cardsArray.forEach(card => cardsGrid.appendChild(card));
    }
});

// Delete card functionality
function deleteCard(btn, recordId) {
    const card = btn.closest('.history-card');

    // First delete from database
    fetch(`/history/delete/${recordId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            // Only remove from screen AFTER database confirms deletion
            card.style.opacity = '0';
            card.style.transform = 'scale(0.9)';
            
            setTimeout(() => {
                card.remove();
                
                // Check if grid is empty after deletion
                const cardsGrid = document.getElementById('cardsGrid');
                if (cardsGrid && cardsGrid.children.length === 0) {
                    window.location.reload();
                }
            }, 400); // Wait for transition duration
        } else {
            alert('Could not delete. Please try again.');
        }
    })
    .catch(err => {
        alert('Something went wrong. Please try again.');
        console.error(err);
    });
}
