import market from './interior-market.webp';
import workshop from './interior-workshop.webp';
import cabin from './interior-cabin.webp';

const artwork = {
    market: { src: market, roof: 405 },
    workshop: { src: workshop, roof: 470 },
    cabin: { src: cabin, roof: 490 },
};

// Each layer crops the same Vite-imported photograph. The two side beams
// grow with the live content while the roof and snowy foundation keep their height.
export default function VillageFacade({ room }) {
    const { src, roof } = artwork[room];
    const width = 1440;
    const height = 960;
    const beam = 260;
    const snow = 125;
    const wall = height - roof - snow;
    const layers = [
        ['roof', 0, 0, width, roof],
        ['left', 0, roof, beam, wall],
        ['right', width - beam, roof, beam, wall],
        ['foundation', 0, height - snow, width, snow],
    ];

    return <div className="village-facade" aria-hidden="true">
        {layers.map(([part, x, y, cropWidth, cropHeight]) =>
            <div key={part} className={`village-facade-${part}`}>
                <img src={src} alt="" draggable={false} style={{
                    width: `${width / cropWidth * 100}%`,
                    height: `${height / cropHeight * 100}%`,
                    left: `${-x / cropWidth * 100}%`,
                    top: `${-y / cropHeight * 100}%`,
                }} />
            </div>)}
    </div>;
}
